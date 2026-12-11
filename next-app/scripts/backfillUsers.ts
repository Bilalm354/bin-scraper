import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { closeDb, db } from "../db";
import { usersTable } from "../db/schema";
import {
  hasFreeCouncilAddressAdapter,
  lookupCouncilAddresses,
} from "../lib/councils/councilAddressAdapters";
import {
  lookupAddressesByPostcode,
  matchAddressByHouseNumber,
  type OsAddressCandidate,
} from "../lib/councils/resolveAddressUprn";
import {
  findCouncilByLegacyWebsite,
  findCouncilBySlug,
  lookupCouncilByPostcode,
} from "../lib/councils/resolveCouncil";
import {
  buildAddressKey,
  normalizePropertyIdentifier,
  tryNormalizeUkPhone,
  tryNormalizeUkPostcode,
} from "../lib/normalize";

async function backfillUsers(apply: boolean) {
  const users = await db.select().from(usersTable);
  const addressCache = new Map<string, OsAddressCandidate[]>();

  console.log({
    msg: "Loaded users for backfill",
    mode: apply ? "APPLY" : "DRY_RUN",
    totalUsers: users.length,
  });

  let updatedCount = 0;

  for (const user of users) {
    const normalizedPhone = tryNormalizeUkPhone(user.phone) ?? user.phone;
    const normalizedPostcode =
      tryNormalizeUkPostcode(user.postcode) ?? user.postcode;
    const validPostcode = tryNormalizeUkPostcode(normalizedPostcode);
    const normalizedHouse = (() => {
      try {
        return normalizePropertyIdentifier(String(user.houseNumber));
      } catch {
        return String(user.houseNumber);
      }
    })();

    let councilSlug = user.councilSlug;
    if (!councilSlug) {
      councilSlug =
        findCouncilByLegacyWebsite(user.councilWebsite)?.councilSlug ?? null;
    }
    if (!councilSlug && validPostcode) {
      try {
        const lookup = await lookupCouncilByPostcode(validPostcode);
        councilSlug = lookup.council?.councilSlug ?? null;
      } catch (error) {
        console.warn({
          msg: "Postcode lookup failed during backfill",
          userId: user.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    const council = councilSlug ? findCouncilBySlug(councilSlug) : null;
    const validCouncilSlug = council ? council.councilSlug : councilSlug;

    let uprn = user.uprn?.trim() || null;
    let street = user.street?.trim() || null;
    let city = user.city?.trim() || null;

    if (
      !uprn &&
      validPostcode &&
      validCouncilSlug &&
      hasFreeCouncilAddressAdapter(validCouncilSlug)
    ) {
      try {
        const cacheKey = `${validCouncilSlug}:${validPostcode}`;
        let candidates = addressCache.get(cacheKey);
        if (!candidates) {
          candidates = await lookupCouncilAddresses(
            validCouncilSlug,
            validPostcode
          );
          addressCache.set(cacheKey, candidates);
        }
        const matched = matchAddressByHouseNumber(candidates, {
          houseNumber: normalizedHouse,
          street,
        });
        if (matched) {
          uprn = matched.uprn;
          if (!street && matched.street) street = matched.street;
          if (!city && matched.city) city = matched.city;
        }
      } catch (error) {
        console.warn({
          msg: "Free council address lookup failed during backfill",
          userId: user.id,
          councilSlug: validCouncilSlug,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    if (!uprn && validPostcode && process.env.OS_PLACES_API_KEY?.trim()) {
      try {
        const osCacheKey = `os:${validPostcode}`;
        let candidates = addressCache.get(osCacheKey);
        if (!candidates) {
          candidates = await lookupAddressesByPostcode(validPostcode);
          addressCache.set(osCacheKey, candidates);
        }
        const matched = matchAddressByHouseNumber(candidates, {
          houseNumber: normalizedHouse,
          street,
        });
        if (matched) {
          uprn = matched.uprn;
          if (!street && matched.street) street = matched.street;
          if (!city && matched.city) city = matched.city;
        }
      } catch (error) {
        console.warn({
          msg: "OS Places UPRN lookup failed during backfill",
          userId: user.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    const addressKey = buildAddressKey({
      councilSlug: validCouncilSlug || "pending",
      uprn,
      postcode: normalizedPostcode,
      houseNumber: normalizedHouse,
    });

    const manageToken =
      user.manageToken || crypto.randomBytes(12).toString("base64url");

    const changes: string[] = [];
    if (normalizedPhone !== user.phone) changes.push("phone");
    if (normalizedPostcode !== user.postcode) changes.push("postcode");
    if (normalizedHouse !== user.houseNumber) changes.push("houseNumber");
    if ((validCouncilSlug ?? null) !== (user.councilSlug ?? null)) {
      changes.push("councilSlug");
    }
    if ((uprn ?? null) !== (user.uprn ?? null)) changes.push("uprn");
    if ((street ?? null) !== (user.street ?? null)) changes.push("street");
    if ((city ?? null) !== (user.city ?? null)) changes.push("city");
    if (addressKey !== user.addressKey) changes.push("addressKey");
    if (manageToken !== user.manageToken) changes.push("manageToken");

    if (changes.length === 0) {
      continue;
    }

    console.log({
      msg: apply ? "Updating user record" : "Would update user record",
      userId: user.id,
      councilSlug: validCouncilSlug ?? "unresolved",
      hasUprn: Boolean(uprn),
      changes,
    });

    if (apply) {
      await db
        .update(usersTable)
        .set({
          phone: normalizedPhone,
          postcode: normalizedPostcode,
          houseNumber: normalizedHouse,
          councilSlug: validCouncilSlug,
          uprn,
          street,
          city,
          addressKey,
          manageToken,
          updatedAt: new Date(),
        })
        .where(eq(usersTable.id, user.id));
    }

    updatedCount += 1;
  }

  console.log({
    msg: "Backfill complete",
    mode: apply ? "APPLY" : "DRY_RUN",
    totalUsers: users.length,
    updatedCount,
  });
}

async function main() {
  const apply = process.argv.includes("--apply");
  try {
    await backfillUsers(apply);
  } finally {
    await closeDb();
  }
}

main();
