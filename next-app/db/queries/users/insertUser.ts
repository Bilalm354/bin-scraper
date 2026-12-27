import { db } from "../../index";
import { usersTable } from "../../schema";

export async function insertUser({
  fullName,
  phone,
  emailAddress,
  houseNumber,
  isActive,
  postcode,
  street,
  city,
  councilSlug,
  uprn,
  addressKey,
  phoneVerifiedAt,
  consentGivenAt,
  manageToken,
  signupSource,
  signupReferrer,
  signupLandingPath,
}: typeof usersTable.$inferInsert): Promise<{ id: number }> {
  const [inserted] = await db
    .insert(usersTable)
    .values({
      fullName,
      phone,
      emailAddress,
      houseNumber,
      isActive,
      postcode,
      street,
      city,
      councilSlug,
      uprn,
      addressKey,
      phoneVerifiedAt,
      consentGivenAt,
      manageToken,
      signupSource,
      signupReferrer,
      signupLandingPath,
    })
    .returning({ id: usersTable.id });

  return inserted;
}
