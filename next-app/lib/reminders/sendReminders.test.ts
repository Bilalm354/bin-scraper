import {
  sendReminders,
  type NotificationLogInsert,
  type ReminderCandidateUser,
  type SendRemindersStore,
} from "./sendReminders";

describe("sendReminders", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    process.env.SMS_MODE = "test";
    process.env.SMS_TEST_ALLOWLIST = "447700900123";
    process.env.VOODOO_SMS_API_KEY = "test-key";
    process.env.NEXT_PUBLIC_APP_URL = "https://binday.org";
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  const makeUsers = (): ReminderCandidateUser[] => [
    {
      id: 1,
      phone: "447700900123",
      addressKey: "boston:sw1a1aa:1",
      councilSlug: "boston",
      councilWebsite: null,
      uprn: null,
      postcode: "SW1A 1AA",
      houseNumber: "1",
      expectedWeekday: 1,
    },
    {
      id: 2,
      phone: "447999999999",
      addressKey: "boston:sw1a1aa:1",
      councilSlug: "boston",
      councilWebsite: null,
      uprn: null,
      postcode: "SW1A 1AA",
      houseNumber: "1",
      expectedWeekday: 1,
    },
    {
      id: 3,
      phone: "447888888888",
      addressKey: "camden:nw18qp:27",
      councilSlug: "camden",
      councilWebsite: null,
      uprn: null,
      postcode: "NW1 8QP",
      houseNumber: "27",
      expectedWeekday: 1,
    },
    {
      id: 4,
      phone: "447777777777",
      addressKey: "st-helens:wa101aa:5",
      councilSlug: "st-helens",
      councilWebsite: null,
      uprn: null,
      postcode: "WA10 1AA",
      houseNumber: "5",
      expectedWeekday: 1,
    },
  ];

  it("reserves before sending, deduplicates concurrent 23505 reserves, and finalizes results", async () => {
    const events: string[] = [];
    const logs: Array<NotificationLogInsert & { id: number }> = [];
    const alerts: Array<{ title: string; summary: string }> = [];

    let nextId = 100;
    const store: SendRemindersStore = {
      getActiveUsers: async () => [
        ...makeUsers(),
        {
          id: 5,
          phone: "447666666666",
          addressKey: "boston:sw1a1aa:1",
          councilSlug: "boston",
          councilWebsite: null,
          uprn: null,
          postcode: "SW1A 1AA",
          houseNumber: "1",
          expectedWeekday: 1,
        },
      ],
      getCollectionsBetween: async (from, to) => {
        expect([from, to]).toEqual(["2026-11-23", "2027-01-04"]);
        return [
          {
            addressKey: "boston:sw1a1aa:1",
            collectionDate: "2026-12-14",
            binTypes: ["Blue Recycling Bin", "Food Caddy"],
          },
          {
            addressKey: "camden:nw18qp:27",
            collectionDate: "2026-12-14",
            binTypes: ["Rubbish"],
          },
        ];
      },
      getHolidayOverrides: async () => [],
      getAlreadySentLiveUserIds: async () => new Set([3]),
      countUnfinishedLiveTexts: async () => 0,
      reserveNotificationLog: async (row) => {
        events.push(`reserve:${row.userId}:${row.status}`);
        if (row.userId === 5) {
          const dupErr = Object.assign(new Error("duplicate key"), {
            code: "23505",
          });
          throw dupErr;
        }
        const id = nextId++;
        logs.push({ ...row, id });
        return { id };
      },
      finalizeNotificationLog: async (id, update) => {
        events.push(`finalize:${id}:${update.status}`);
        const target = logs.find((l) => l.id === id);
        if (target) {
          target.status = update.status;
          target.segments = update.segments;
          target.providerMessageId = update.providerMessageId ?? null;
          target.error = update.error ?? null;
        }
      },
    };

    const errSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    const sendSmsFn = jest
      .fn()
      .mockImplementationOnce(async () => {
        events.push("send:1");
        return {
          status: "sent",
          segments: 1,
          encoding: "GSM-7",
          providerMessageId: "voodoo-1",
        };
      })
      .mockImplementationOnce(async () => {
        events.push("send:2");
        throw new Error("Temporary network failure");
      });

    const summary = await sendReminders({
      now: new Date("2026-12-13T18:30:00Z"),
      store,
      sendSmsFn,
      fetchBankHolidaysFn: async () => [],
      alertFn: async ({ title, summary: s }) => {
        alerts.push({ title, summary: s });
        return { sent: true };
      },
      generateToken: () => "tok12345678",
    });

    // User 4 has no collection tomorrow; user 3 already sent; user 5 hit 23505 reserve; user 1 sent; user 2 failed
    expect(summary).toEqual({
      date: "2026-12-14",
      mode: "test",
      targeted: 4,
      sent: 1,
      dryRun: 0,
      blocked: 0,
      failed: 1,
      skippedAlreadySent: 2,
      movedNotices: 0,
      unsureNotices: 0,
    });

    // Texts overlap, but each one is reserved, sent and saved in that order.
    const inOrder = (names: string[]) => events.filter((e) => names.includes(e));
    for (const steps of [
      ["reserve:1:sending", "send:1", "finalize:100:sent"],
      ["reserve:2:sending", "send:2", "finalize:101:failed"],
    ]) {
      expect(inOrder(steps)).toEqual(steps);
    }
    expect(events).toHaveLength(7);

    expect(sendSmsFn).toHaveBeenCalledTimes(2);
    expect(sendSmsFn.mock.calls[0][0].message).toContain(
      "Bin Day: Tomorrow (Mon 14 Dec) - Blue Recycling Bin & Food Caddy\nCheck: binday.org/c/boston\nStop or report: binday.org/r/tok12345678"
    );

    expect(logs).toHaveLength(2);
    expect(logs[0]).toMatchObject({
      userId: 1,
      status: "sent",
      binCount: 2,
      providerMessageId: "voodoo-1",
    });
    expect(logs[1]).toMatchObject({
      userId: 2,
      status: "failed",
      binCount: 2,
      error: "Temporary network failure",
    });
    expect(alerts).toHaveLength(1);

    errSpy.mockRestore();
  });

  it("texts that tomorrow's collection moved, then still reminds before the real day", async () => {
    const logs: NotificationLogInsert[] = [];
    const store: SendRemindersStore = {
      getActiveUsers: async () => [
        { ...makeUsers()[0], councilSlug: "west-suffolk", expectedWeekday: 3 },
      ],
      getCollectionsBetween: async () =>
        ["2026-12-23", "2027-01-02"].map((collectionDate) => ({
          addressKey: "boston:sw1a1aa:1",
          collectionDate,
          binTypes: ["Food Bins"],
        })),
      // Same rule as the database: one live text per user and date.
      getHolidayOverrides: async () => [],
      countUnfinishedLiveTexts: async () => 0,
      getAlreadySentLiveUserIds: async (date) =>
        new Set(logs.filter((l) => l.collectionDate === date).map((l) => l.userId)),
      reserveNotificationLog: async (row) => ({ id: logs.push(row) }),
      finalizeNotificationLog: async () => {},
    };
    const sendSmsFn = jest.fn(async () => ({
      status: "sent" as const,
      segments: 1,
      encoding: "GSM-7" as const,
    }));
    const run = (day: string) =>
      sendReminders({
        now: new Date(`${day}T18:30:00Z`),
        store,
        sendSmsFn,
        fetchBankHolidaysFn: async () => [],
      });

    expect(await run("2026-12-29")).toMatchObject({ sent: 1, movedNotices: 1 });
    expect(await run("2026-12-29")).toMatchObject({ sent: 0, skippedAlreadySent: 1 });
    expect(await run("2026-12-30")).toMatchObject({ targeted: 0 });
    expect(await run("2027-01-01")).toMatchObject({ sent: 1, movedNotices: 0 });

    expect(logs.map((l) => [l.collectionDate, l.binCount])).toEqual([
      ["2026-12-30", 0],
      ["2027-01-02", 1],
    ]);
    expect(logs[0].message).toContain("No collection tomorrow (Wed 30 Dec)");
    expect(logs[1].message).toContain("Tomorrow (Sat 2 Jan, not the usual Wed)");
  });

  describe("when texts fail", () => {
    const NO_CREDITS =
      'Voodoo SMS HTTP 400 Bad Request: {"error":{"code":21,"msg":"You have no credits"}}';

    const makeRun = (unfinished = 0) => {
      const logs: NotificationLogInsert[] = [];
      const store: SendRemindersStore = {
        getActiveUsers: async () =>
          Array.from({ length: 9 }, (_, i) => ({ ...makeUsers()[0], id: i + 1 })),
        getCollectionsBetween: async () => [
          {
            addressKey: "boston:sw1a1aa:1",
            collectionDate: "2026-12-14",
            binTypes: ["Food Caddy"],
          },
        ],
        getHolidayOverrides: async () => [],
        getAlreadySentLiveUserIds: async () =>
          new Set(logs.filter((l) => l.status === "sent").map((l) => l.userId)),
        countUnfinishedLiveTexts: async () => unfinished,
        reserveNotificationLog: async (row) => ({ id: logs.push({ ...row }) }),
        finalizeNotificationLog: async (id, update) => {
          logs[id - 1].status = update.status;
        },
      };
      const alertFn = jest.fn(async () => ({ sent: true }));
      const run = (
        sendSmsFn: NonNullable<Parameters<typeof sendReminders>[0]>["sendSmsFn"],
        isRetry = false
      ) =>
        sendReminders({
          now: new Date("2026-12-13T18:30:00Z"),
          store,
          sendSmsFn,
          alertFn,
          isRetry,
          fetchBankHolidaysFn: async () => [],
        });
      return { run, alertFn };
    };
    const ok = async () => ({
      status: "sent" as const,
      segments: 1,
      encoding: "GSM-7" as const,
    });

    it("says the credits ran out, then the retry texts only those missed", async () => {
      const errSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      const { run, alertFn } = makeRun();
      let left = 6;
      const first = await run(async () => {
        if (left-- <= 0) throw new Error(NO_CREDITS);
        return ok();
      });
      expect(first).toMatchObject({ sent: 6, failed: 3 });
      expect(alertFn).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Out of SMS credits: reminders failed" })
      );

      const retrySend = jest.fn(ok);
      const second = await run(retrySend, true);
      expect(second).toMatchObject({ sent: 3, failed: 0, skippedAlreadySent: 6 });
      expect(retrySend).toHaveBeenCalledTimes(3);
      errSpy.mockRestore();
    });

    it("sends several at once, up to the limit", async () => {
      let active = 0;
      let most = 0;
      await makeRun().run(async () => {
        most = Math.max(most, ++active);
        await new Promise((resolve) => setTimeout(resolve, 5));
        active -= 1;
        return ok();
      });
      expect(most).toBe(3);
    });

    it("reports texts that stopped part way instead of resending them", async () => {
      const { run, alertFn } = makeRun(2);
      await run(ok, true);
      expect(alertFn).toHaveBeenCalledTimes(1);
      expect(alertFn).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Some reminders may not have been sent" })
      );
    });
  });

  describe("bank holidays for a council we cannot read", () => {
    const run = async (
      now: string,
      fetchBankHolidaysFn = async () => [
        { title: "Easter Monday", date: "2027-03-29" },
      ]
    ) => {
      const sendSmsFn = jest.fn(async () => ({
        status: "sent" as const,
        segments: 1,
        encoding: "GSM-7" as const,
      }));
      const alertFn = jest.fn(async () => ({ sent: true }));
      const summary = await sendReminders({
        now: new Date(now),
        sendSmsFn,
        alertFn,
        fetchBankHolidaysFn,
        store: {
          getActiveUsers: async () => [makeUsers()[0]],
          getCollectionsBetween: async () => [
            {
              addressKey: "boston:sw1a1aa:1",
              collectionDate: "2027-03-29",
              binTypes: ["Food Waste Caddy"],
            },
          ],
          getHolidayOverrides: async () => [],
          getAlreadySentLiveUserIds: async () => new Set(),
          countUnfinishedLiveTexts: async () => 0,
          reserveNotificationLog: async () => ({ id: 1 }),
          finalizeNotificationLog: async () => {},
        },
      });
      return { summary, alertFn, texts: JSON.stringify(sendSmsFn.mock.calls) };
    };

    it("says the date may change when nobody has confirmed it", async () => {
      const { summary, texts } = await run("2027-03-28T17:30:00Z");
      expect(summary).toMatchObject({ sent: 1, unsureNotices: 1 });
      expect(texts).toContain("may change for the bank holiday");
    });

    it("asks us to check by hand three days before", async () => {
      const { summary, alertFn } = await run("2027-03-26T18:30:00Z");
      expect(summary.targeted).toBe(0);
      expect(alertFn).toHaveBeenCalledTimes(1);
      expect(alertFn).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Check bin dates by hand: boston",
          url: "https://www.boston.gov.uk/findwastecollections",
        })
      );
    });

    it("still sends when the bank holiday list is unavailable", async () => {
      const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
      const { summary } = await run("2027-03-28T17:30:00Z", async () => {
        throw new Error("down");
      });
      expect(summary).toMatchObject({ sent: 1, unsureNotices: 0 });
      warn.mockRestore();
    });
  });
});
