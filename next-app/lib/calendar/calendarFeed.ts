import crypto from "node:crypto";
import { and, asc, eq, gte, isNull } from "drizzle-orm";
import { db } from "../../db";
import { upcomingCollectionsTable, usersTable } from "../../db/schema";
import { getUkDateString } from "../date/ukDate";
import {
  resolvePortalAddressKey,
  type AddressIdentity,
} from "../reminders/portalAddress";
import { defaultPortalStore, type PortalStore } from "../reminders/portalService";
import { buildBinCalendar, type CalendarCollection } from "./buildBinCalendar";

const CALENDAR_TOKEN_REGEX = /^[A-Za-z0-9_-]{24}$/;

export interface CalendarStore {
  findAddressByCalendarToken(token: string): Promise<AddressIdentity | null>;
  getCollectionsFrom(
    addressKey: string,
    fromDate: string
  ): Promise<CalendarCollection[]>;
  /** Saves the token only if the user has none, and returns the one in use. */
  createTokenIfMissing(userId: number, token: string): Promise<string | null>;
  replaceToken(userId: number, token: string): Promise<string | null>;
}

export const defaultCalendarStore: CalendarStore = {
  async findAddressByCalendarToken(token) {
    const [user] = await db
      .select({
        councilSlug: usersTable.councilSlug,
        councilWebsite: usersTable.councilWebsite,
        addressKey: usersTable.addressKey,
        uprn: usersTable.uprn,
        postcode: usersTable.postcode,
        houseNumber: usersTable.houseNumber,
      })
      .from(usersTable)
      .where(eq(usersTable.calendarToken, token))
      .limit(1);
    return user ?? null;
  },

  async getCollectionsFrom(addressKey, fromDate) {
    return db
      .select({
        collectionDate: upcomingCollectionsTable.collectionDate,
        binTypes: upcomingCollectionsTable.binTypes,
      })
      .from(upcomingCollectionsTable)
      .where(
        and(
          eq(upcomingCollectionsTable.addressKey, addressKey),
          gte(upcomingCollectionsTable.collectionDate, fromDate)
        )
      )
      .orderBy(asc(upcomingCollectionsTable.collectionDate));
  },

  async createTokenIfMissing(userId, token) {
    await db
      .update(usersTable)
      .set({ calendarToken: token, updatedAt: new Date() })
      .where(and(eq(usersTable.id, userId), isNull(usersTable.calendarToken)));
    const [user] = await db
      .select({ calendarToken: usersTable.calendarToken })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);
    return user?.calendarToken ?? null;
  },

  async replaceToken(userId, token) {
    const [user] = await db
      .update(usersTable)
      .set({ calendarToken: token, updatedAt: new Date() })
      .where(eq(usersTable.id, userId))
      .returning({ calendarToken: usersTable.calendarToken });
    return user?.calendarToken ?? null;
  },
};

export function generateCalendarToken(): string {
  return crypto.randomBytes(18).toString("base64url");
}

/** Returns the feed for `<token>.ics`, or null if the link is not valid. */
export async function loadCalendarFeed(
  file: string,
  store: CalendarStore = defaultCalendarStore,
  now: Date = new Date()
): Promise<string | null> {
  const token = file.replace(/\.ics$/, "");
  if (!CALENDAR_TOKEN_REGEX.test(token)) return null;

  const address = await store.findAddressByCalendarToken(token);
  if (!address) return null;

  const collections = await store.getCollectionsFrom(
    resolvePortalAddressKey(address),
    getUkDateString(now)
  );
  return buildBinCalendar({ collections, uidSeed: token, now });
}

/** Creates the user's calendar link, or swaps it for a new one when `reset`. */
export async function issueCalendarToken(
  { token, reset }: { token: string; reset: boolean },
  portalStore: Pick<PortalStore, "resolveByToken"> = defaultPortalStore,
  store: CalendarStore = defaultCalendarStore
): Promise<{ ok: true; calendarToken: string } | { ok: false; error: string }> {
  const ctx = await portalStore.resolveByToken(token);
  const fresh = generateCalendarToken();
  const calendarToken = !ctx
    ? null
    : reset
      ? await store.replaceToken(ctx.user.id, fresh)
      : await store.createTokenIfMissing(ctx.user.id, fresh);

  return calendarToken
    ? { ok: true, calendarToken }
    : { ok: false, error: "This management link is invalid or expired." };
}
