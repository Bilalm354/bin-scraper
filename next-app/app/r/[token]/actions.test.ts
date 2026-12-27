import {
  confirmPortalDates,
  eraseUserFromPortal,
  loadPortalView,
  submitPortalFeedback,
  updatePortalSubscription,
  type PortalStore,
  type ResolvedPortalContext,
} from "@/lib/reminders/portalService";

describe("reminder portal service", () => {
  const makeContext = (): ResolvedPortalContext => ({
    user: {
      id: 99,
      phone: "447700900123",
      postcode: "SW1A 1AA",
      houseNumber: "1",
      uprn: null,
      councilSlug: "boston",
      councilWebsite: null,
      addressKey: "boston:sw1a1aa:1",
      isActive: true,
      unsubscribedAt: null,
    },
    notificationLog: {
      id: 7,
      collectionDate: "2026-12-14",
      message: "Bin Day: Tomorrow...",
    },
  });

  const makeMockStore = (): PortalStore & {
    insertedReports: Array<Record<string, unknown>>;
    attachedUrl?: string;
    subscriptionStates: boolean[];
    deletedUserIds: number[];
  } => {
    const state = {
      insertedReports: [] as Array<Record<string, unknown>>,
      attachedUrl: undefined as string | undefined,
      subscriptionStates: [] as boolean[],
      deletedUserIds: [] as number[],
      resolveByToken: async (token: string) =>
        token === "valid-tok" ? makeContext() : null,
      getUpcomingCollections: async () => [
        {
          collectionDate: "2026-12-14",
          binTypes: ["Blue Recycling Bin"],
        },
      ],
      insertFeedbackReport: async (data: {
        notificationLogId: number | null;
        userId: number;
        councilSlug: string;
        collectionDate: string | null;
        category: string;
        note: string | null;
      }) => {
        state.insertedReports.push(data);
        return { id: 501 };
      },
      attachGithubIssueUrl: async (_id: number, url: string) => {
        state.attachedUrl = url;
      },
      setUserSubscription: async (_userId: number, active: boolean) => {
        state.subscriptionStates.push(active);
      },
      deleteUser: async (userId: number) => {
        state.deletedUserIds.push(userId);
      },
    };
    return state;
  };

  it("loads portal view with masked phone and outcode only", async () => {
    const store = makeMockStore();
    const view = await loadPortalView("valid-tok", store);

    expect(view).toEqual({
      maskedPhone: "••••0123",
      outcode: "SW1A",
      councilName: "Boston",
      councilSlug: "boston",
      isSubscribed: true,
      isSettingUp: false,
      reportedDate: "2026-12-14",
      upcoming: [
        { collectionDate: "2026-12-14", binTypes: ["Blue Recycling Bin"] },
      ],
    });
    expect(await loadPortalView("missing-tok", store)).toBeNull();
  });

  it("shows people waiting for their council as setting up, not paused", async () => {
    const store = makeMockStore();
    const load = (unsubscribedAt: Date | null) => {
      const ctx = makeContext();
      ctx.user.isActive = false;
      ctx.user.unsubscribedAt = unsubscribedAt;
      return loadPortalView("valid-tok", {
        ...store,
        resolveByToken: async () => ctx,
      });
    };

    expect(await load(null)).toMatchObject({
      isSubscribed: false,
      isSettingUp: true,
    });
    expect(await load(new Date())).toMatchObject({
      isSubscribed: false,
      isSettingUp: false,
    });
  });

  it("submits inaccurate reminder feedback, creates zero-PII GitHub issue, and alerts Discord", async () => {
    const store = makeMockStore();
    const issuePayloads: Array<{
      title: string;
      body: string;
      labels: string[];
      dedupKey: string;
    }> = [];
    const alerts: string[] = [];

    const res = await submitPortalFeedback(
      {
        token: "valid-tok",
        category: "wrong_bin",
        note: "Should be green bin, call me on 07700900123",
      },
      {
        store,
        createIssueFn: async (opts) => {
          issuePayloads.push(opts);
          return {
            action: "created",
            issueNumber: 88,
            issueUrl: "https://github.com/Bilalm354/bin-scraper/issues/88",
          };
        },
        alertFn: async ({ title }) => {
          alerts.push(title);
          return { sent: true };
        },
      }
    );

    expect(res).toEqual({
      ok: true,
      issueUrl: "https://github.com/Bilalm354/bin-scraper/issues/88",
    });
    expect(store.attachedUrl).toBe(
      "https://github.com/Bilalm354/bin-scraper/issues/88"
    );
    expect(issuePayloads[0].labels).toEqual(["inaccurate-report"]);
    expect(issuePayloads[0].dedupKey).toBe("report:boston:2026-12-14");
    expect(issuePayloads[0].body).not.toContain("07700900123");
    expect(issuePayloads[0].body).toContain("[REDACTED_PHONE]");
    expect(alerts).toEqual(["Inaccurate Reminder Reported"]);
  });

  it("saves a yes to the dates question as already resolved", async () => {
    const store = makeMockStore();
    expect(await confirmPortalDates({ token: "valid-tok" }, store)).toEqual({
      ok: true,
    });
    expect(store.insertedReports).toEqual([
      expect.objectContaining({
        userId: 99,
        category: "dates_confirmed",
        resolvedAt: expect.any(Date),
      }),
    ]);
    expect(await confirmPortalDates({ token: "nope" }, store)).toMatchObject({
      ok: false,
    });
  });

  it("toggles subscription and deletes user data cleanly", async () => {
    const store = makeMockStore();

    expect(
      await updatePortalSubscription({ token: "valid-tok", active: false }, store)
    ).toEqual({ ok: true, active: false });
    expect(store.subscriptionStates).toEqual([false]);

    expect(await eraseUserFromPortal({ token: "valid-tok" }, store)).toEqual({
      ok: true,
    });
    expect(store.deletedUserIds).toEqual([99]);
  });
});
