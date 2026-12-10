import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { closeDb, db } from "../db";
import { usersTable } from "../db/schema";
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
    if (!councilSlug && tryNormalizeUkPostcode(normalizedPostcode)) {
      try {
        const lookup = await lookupCouncilByPostcode(normalizedPostcode);
        councilSlug = lookup.council?.councilSlug ?? null;
      } catch (error) {
        console.warn({
          msg: "Postcode lookup failed during backfill",
          userId: user.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    const validCouncilSlug =
      councilSlug && findCouncilBySlug(councilSlug) ? councilSlug : councilSlug;

    const addressKey = buildAddressKey({
      councilSlug: validCouncilSlug || "pending",
      uprn: user.uprn,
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
    if (addressKey !== user.addressKey) changes.push("addressKey");
    if (manageToken !== user.manageToken) changes.push("manageToken");

    if (changes.length === 0) {
      continue;
    }

    console.log({
      msg: apply ? "Updating user record" : "Would update user record",
      userId: user.id,
      councilSlug: validCouncilSlug ?? "unresolved",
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
