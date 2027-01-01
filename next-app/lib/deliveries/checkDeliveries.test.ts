import {
  checkDeliveries,
  fetchDeliveryStatus,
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
  expect(deliveryLabel("failed", null).tone).toBe("bad");
});

describe("fetchDeliveryStatus", () => {
  const reply = (body: unknown, status = 200) => {
    global.fetch = jest.fn(async () => ({
      ok: status < 400,
      status,
      json: async () => body,
    })) as unknown as typeof fetch;
  };

  it("reads the status of the text it asked about", async () => {
    reply({ limit: 25, report: [{ message_id: "a", status: "DELIVERED" }] });
    expect(await fetchDeliveryStatus("a")).toBe("delivered");
  });

  it("treats an empty report as no news yet", async () => {
    reply({ report: [] });
    expect(await fetchDeliveryStatus("a")).toBe("pending");
  });

  it.each([
    ["another text", { report: [{ message_id: "b", status: "DELIVERED" }] }, 200],
    ["a new format", { messages: [] }, 200],
    ["an error", {}, 400],
  ])("fails on %s", async (_name, body, status) => {
    reply(body, status);
    await expect(fetchDeliveryStatus("a")).rejects.toThrow("Voodoo report");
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
    >["fetchStatus"]
  ) => {
    const saved: Record<number, string> = {};
    const alertFn = jest.fn(async () => ({ sent: true }));
    const summary = await checkDeliveries({
      fetchStatus,
      alertFn,
      store: {
        getUnsettledTexts: async () => texts,
        saveDelivery: async (id, status) => void (saved[id] = status),
      },
    });
    return { summary, saved, alerts: JSON.stringify(alertFn.mock.calls) };
  };

  it("saves each result and alerts only about texts that did not arrive", async () => {
    const { summary, saved, alerts } = await run(async (id) =>
      id === "ok" ? "delivered" : id === "lost" ? "not_delivered" : "pending"
    );
    expect(saved).toEqual({ 1: "delivered", 2: "not_delivered", 3: "pending" });
    expect(summary).toMatchObject({ checked: 3, notDelivered: 1, errors: 0 });
    expect(alerts).toContain("1 text(s) did not reach the phone: user 12 (boston)");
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
