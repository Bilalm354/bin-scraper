import { isAdminAuthenticated } from "@/lib/auth/adminAuth";
import { recordVisit } from "@/lib/visits/siteVisits";
import { visitSourceSchema } from "@/lib/visits/visitSource";

/** Saves an anonymous visit. It always answers 204, so it tells callers nothing. */
export async function POST(request: Request): Promise<Response> {
  const done = new Response(null, { status: 204 });
  // Previews share the live database, and the owner's own visits are not traffic.
  if (process.env.VERCEL_ENV === "preview") return done;

  const visit = visitSourceSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!visit.success) return done;

  try {
    if (await isAdminAuthenticated()) return done;
    await recordVisit(visit.data, request.headers.get("user-agent") ?? "");
  } catch (error) {
    console.error({
      msg: "Failed saving visit",
      error: error instanceof Error ? error.message : String(error),
    });
  }
  return done;
}
