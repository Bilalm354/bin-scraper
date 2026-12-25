import { parseIcsCollections } from "../providers/icsProvider";
import { buildBinCalendar } from "./buildBinCalendar";
import {
  generateCalendarToken,
  issueCalendarToken,
  loadCalendarFeed,
  type CalendarStore,
} from "./calendarFeed";
import type { ResolvedPortalContext } from "../reminders/portalService";

const now = new Date("2026-12-25T10:00:00Z");
const collections = [
  {
    collectionDate: "2026-12-31",
    binTypes: ["Blue Recycling Bin", "Food Waste Caddy"],
  },
];

const user: ResolvedPortalContext["user"] = {
  id: 99,
  phone: "447700900123",
  postcode: "SW1A 1AA",
  houseNumber: "Rose Cottage",
  uprn: "100001",
  councilSlug: "boston",
  councilWebsite: null,
  addressKey: "boston:uprn:100001",
  isActive: true,
  unsubscribedAt: null,
  calendarToken: null,
};

function makeStore() {
  const state = { token: null as string | null, fromDates: [] as string[] };
  const store: CalendarStore = {
    findAddressByCalendarToken: async (token) =>
      token === state.token ? user : null,
    getCollectionsFrom: async (addressKey, fromDate) => {
      state.fromDates.push(fromDate);
      return addressKey === user.addressKey ? collections : [];
    },
    createTokenIfMissing: async (_id, token) => (state.token ??= token),
    replaceToken: async (_id, token) => (state.token = token),
  };
  return { state, store };
}

const portal = {
  resolveByToken: async (token: string) =>
    token === "manage-tok" ? { user, notificationLog: null } : null,
};

async function issue(store: CalendarStore, reset = false) {
  const res = await issueCalendarToken(
    { token: "manage-tok", reset },
    portal,
    store
  );
  if (!res.ok) throw new Error(res.error);
  return res.calendarToken;
}

describe("buildBinCalendar", () => {
  it("writes one all-day event per date, across a year end", () => {
    const ics = buildBinCalendar({ collections, uidSeed: "s", now });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261231\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20270101\r\n");
    expect(ics).toContain("SUMMARY:Blue Recycling Bin\\, Food Waste Caddy\r\n");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  });

  it("escapes and folds council text so it cannot add its own lines", () => {
    const bin = `Déchets; a\\b\r\nLOCATION:1 High St ${"é".repeat(80)}`;
    const ics = buildBinCalendar({
      collections: [{ collectionDate: "2026-12-31", binTypes: [bin] }],
      uidSeed: "s",
      now,
    });
    expect(ics).not.toMatch(/^LOCATION/m);
    expect(ics).toContain("SUMMARY:Déchets\\; a\\\\b LOCATION:1 High St ");
    for (const line of ics.split("\r\n")) {
      expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    }
    expect(parseIcsCollections(ics, "2026-12-25")).toHaveLength(1);
  });

  it("is still a valid calendar with no dates", () => {
    const ics = buildBinCalendar({ collections: [], uidSeed: "s", now });
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).not.toContain("BEGIN:VEVENT");
  });
});

describe("calendar link", () => {
  it("shows bin types and dates only", async () => {
    const { state, store } = makeStore();
    const token = await issue(store);
    const ics = await loadCalendarFeed(`${token}.ics`, store, now);

    expect(ics).toContain("Blue Recycling Bin");
    expect(state.fromDates).toEqual(["2026-12-25"]);
    for (const secret of [
      token,
      user.postcode,
      "SW1A",
      user.houseNumber,
      user.uprn!,
      user.phone,
      "boston",
    ]) {
      expect(ics!.toLowerCase()).not.toContain(secret.toLowerCase());
    }
    expect(ics).not.toMatch(/^(LOCATION|DESCRIPTION|ORGANIZER|URL)/m);
  });

  it("keeps event IDs stable between fetches", async () => {
    const { store } = makeStore();
    const token = await issue(store);
    const uid = async (at: Date) =>
      /UID:.*/.exec((await loadCalendarFeed(`${token}.ics`, store, at))!)![0];
    expect(await uid(now)).toBe(await uid(new Date("2026-12-26T10:00:00Z")));
  });

  it("reuses the link until it is reset, then the old one stops working", async () => {
    const { store } = makeStore();
    const first = await issue(store);
    expect(await issue(store)).toBe(first);

    const second = await issue(store, true);
    expect(second).not.toBe(first);
    expect(await loadCalendarFeed(`${first}.ics`, store, now)).toBeNull();
    expect(await loadCalendarFeed(`${second}.ics`, store, now)).not.toBeNull();
  });

  it("rejects bad links, and never accepts the reminder page token", async () => {
    const { store } = makeStore();
    await issue(store);
    for (const file of ["", ".ics", "manage-tok.ics", generateCalendarToken()]) {
      expect(await loadCalendarFeed(file, store, now)).toBeNull();
    }
    expect(
      await issueCalendarToken({ token: "nope", reset: true }, portal, store)
    ).toMatchObject({ ok: false });
  });
});
