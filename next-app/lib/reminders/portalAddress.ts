import {
  findCouncilByLegacyWebsite,
  findCouncilBySlug,
} from "../councils/resolveCouncil";
import { buildAddressKey } from "../normalize";

export interface AddressIdentity {
  councilSlug: string | null;
  councilWebsite: string | null;
  addressKey: string | null;
  uprn: string | null;
  postcode: string;
  houseNumber: string;
}

export function resolvePortalCouncil(
  user: Pick<AddressIdentity, "councilSlug" | "councilWebsite">
) {
  return (
    (user.councilSlug ? findCouncilBySlug(user.councilSlug) : null) ??
    findCouncilByLegacyWebsite(user.councilWebsite)
  );
}

/** The key that a user's cached collections are stored under. */
export function resolvePortalAddressKey(user: AddressIdentity): string {
  return (
    user.addressKey ||
    buildAddressKey({
      councilSlug:
        resolvePortalCouncil(user)?.councilSlug ?? user.councilSlug ?? "pending",
      uprn: user.uprn,
      postcode: user.postcode,
      houseNumber: user.houseNumber,
    })
  );
}
