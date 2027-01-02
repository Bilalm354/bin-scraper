import {
  checkDeliveries,
  createStatusReader,
  type UnsettledText,
} from "./checkDeliveries";
import { deliveryLabel, toDeliveryStatus } from "./deliveryStatus";

const originalEnv = process.env;
const originalFetch = global.fetch;

beforeEach(() => {
  process.env = { ...originalEnv, SMS_MODE: "live", VOODOO_SMS_API_KEY: "k" };
  delete process.env.DATABASE_URL;
});
afterEach(() => {
  process.env = originalEnv;
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

describe("toDeliveryStatus", () => {
  it.each([
    ["DELIVERED", "delivered"],
    ["Undelivered", "not_delivered"],
    ["NOT_DELIVERED", "not_delivered"],
    ["Expired", "not_delivered"],
    ["Rejected", "not_delivered"],
    ["Sent - Awaiting Delivery", "pending"],
    ["something new", "pending"],
    [undefined, "pending"],
  ])("reads %s as %s", (raw, expected) => {
    expect(toDeliveryStatus(raw)).toBe(expected);
  });
});

it("labels a text by what happened to it", () => {
  expect(deliveryLabel("sent", null).label).toBe("sent");
  expect(deliveryLabel("sent", "pending").label).toBe("sent");
  expect(deliveryLabel("sent", "delivered").tone).toBe("good");
  expect(deliveryLabel("sent", "not_delivered").tone).toBe("bad");
  expect(deliveryLabel("failed", null).label).toBe("failed");
  expect(deliveryLabel("failed", "not_delivered").label).toBe("not delivered");
});

describe("createStatusReader", () => {
  const refused = [{ error: { code: 5, msg: "Missing for 447700900123" } }, 400];
  const delivered = (id: string) => [
    { limit: 200, report: [{ message_id: id, status: "DELIVERED" }] },
    200,
  ];
  /** Answers by kind of request, and records what was asked. */
  const voodoo = (replies: {
    list: unknown[];
    plain?: unknown[];
    single?: unknown[];
  }) => {
    const asked: string[] = [];
    global.fetch = jest.fn(async (url: string) => {
      const kind = url.includes("message_id=")
        ? "single"
        : url.includes("limit=")
          ? "list"
          : "plain";
      asked.push(kind);
      const [body, status] = (replies[kind] ?? refused) as [unknown, number];
      return { ok: status < 400, status, json: async () => body };
    }) as unknown as typeof fetch;
    return asked;
  };

  it("works when lookups by ID are refused, reading the list once", async () => {
    const asked = voodoo({
      list: [
        {
          report: [
            { message_id: "a", status: "DELIVERED" },
            { message_id: "b", status: "UNDELIVERED" },
          ],
        },
        200,
      ],
    });
    const read = createStatusReader();
    expect(await Promise.all([read("a"), read("b")])).toEqual([
      "delivered",
      "not_delivered",
    ]);
    expect(asked).toEqual(["list"]);
  });

  it("falls back to the plain request when a limit is refused", async () => {
    const asked = voodoo({ list: refused, plain: delivered("a") });
    expect(await createStatusReader()("a")).toBe("delivered");
    expect(asked).toEqual(["list", "plain"]);
  });

  it("looks a text up by ID when the list does not have it", async () => {
    voodoo({ list: delivered("b"), single: delivered("a") });
    expect(await createStatusReader()("a")).toBe("delivered");
    voodoo({ list: delivered("b"), single: [{ report: [] }, 200] });
    expect(await createStatusReader()("a")).toBe("pending");
  });

  it("says why VoodooSMS refused, without the phone number", async () => {
    voodoo({ list: refused });
    await expect(createStatusReader()("a")).rejects.toThrow(
      "Voodoo report HTTP 400 (code 5, Missing for [number]); list: Voodoo report HTTP 400"
    );
  });

  it("says how many texts the list had when ours is not in it", async () => {
    voodoo({ list: delivered("b") });
    await expect(createStatusReader()("a")).rejects.toThrow(
      "not among 1 recent texts"
    );
  });

  it.each([
    ["another text", delivered("b")],
    ["a new format", [{ messages: [] }, 200]],
    ["an error sent as a success", [{ error: { code: 23 } }, 200]],
  ])("fails on %s", async (_name, single) => {
    voodoo({ list: delivered("b"), single });
    await expect(createStatusReader()("a")).rejects.toThrow("Voodoo report");
  });
});

describe("checkDeliveries", () => {
  const texts: UnsettledText[] = ["ok", "lost", "wait"].map((m, i) => ({
    id: i + 1,
    userId: i + 11,
    councilSlug: "boston",
    providerMessageId: m,
  }));
  const run = async (
    fetchStatus: NonNullable<
      Parameters<typeof checkDeliveries>[0]
    >["fetchStatus"],
    { resendFor, canResend = true }: { resendFor?: string; canResend?: boolean } = {}
  ) => {
    const allowSecondText = jest.fn(async () => canResend);
    const saved: Record<number, string> = {};
    const alertFn = jest.fn(async () => ({ sent: true }));
    const summary = await checkDeliveries({
      fetchStatus,
      alertFn,
      resendFor,
      store: {
        allowSecondText,
        getUnsettledTexts: async () => texts,
        saveDelivery: async (id, status) => void (saved[id] = status),
      },
    });
    return { summary, saved, allowSecondText, alerts: JSON.stringify(alertFn.mock.calls) };
  };

  it("saves each result and alerts only about texts that did not arrive", async () => {
    const { summary, saved, alerts } = await run(async (id) =>
      id === "ok" ? "delivered" : id === "lost" ? "not_delivered" : "pending"
    );
    expect(saved).toEqual({ 1: "delivered", 2: "not_delivered", 3: "pending" });
    expect(summary).toMatchObject({ checked: 3, notDelivered: 1, errors: 0 });
    expect(alerts).toContain("1 text(s) did not reach the phone: user 12 (boston)");
  });

  const oneLost = async (id: string) =>
    id === "lost" ? ("not_delivered" as const) : ("pending" as const);

  it("never resends from the morning check", async () => {
    const { allowSecondText, alerts } = await run(oneLost);
    expect(allowSecondText).not.toHaveBeenCalled();
    expect(alerts).not.toContain("again now");
  });

  it("resends in the evening only for texts reported as not delivered", async () => {
    const { summary, allowSecondText, alerts } = await run(oneLost, {
      resendFor: "2027-01-04",
    });
    expect(allowSecondText).toHaveBeenCalledTimes(1);
    expect(allowSecondText).toHaveBeenCalledWith(texts[1]);
    expect(summary).toMatchObject({ notDelivered: 1, toResend: 1 });
    expect(alerts).toContain("Texting 1 again now.");
  });

  it("does not promise a third text", async () => {
    const { summary, alerts } = await run(oneLost, {
      resendFor: "2027-01-04",
      canResend: false,
    });
    expect(summary).toMatchObject({ toResend: 0 });
    expect(alerts).not.toContain("again now");
  });

  it("says when reports cannot be read, and saves nothing", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    const { saved, alerts } = await run(async () => {
      throw new Error("Voodoo report HTTP 500");
    });
    expect(saved).toEqual({});
    expect(alerts).toContain("3 of 3 checks failed");
  });

  it("does nothing outside live mode", async () => {
    process.env.SMS_MODE = "dry-run";
    expect((await run(async () => "delivered")).summary).toBeNull();
  });
});
