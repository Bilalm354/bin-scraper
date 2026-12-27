import { NextResponse } from "next/server";
import { getCouncilCheckUrl } from "@/lib/councils/councilCheckLink";

/** Short link from texts to the council's own collection day checker. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ council: string }> }
) {
  const url = getCouncilCheckUrl((await params).council.toLowerCase());
  // Temporary, so browsers follow the new address if the council moves its page.
  return NextResponse.redirect(url ?? new URL("/bins", request.url), 307);
}
