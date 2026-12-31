import { getPublicStats } from "@/lib/stats/getPublicStats";

/**
 * The live council and sent-reminder counts, for other sites such as
 * bilalminhas.com. It returns only these, which the homepage already shows.
 */
export async function GET(): Promise<Response> {
  const totals = (await getPublicStats())?.totals;
  const councils = totals?.councils ?? 0;
  if (!totals || councils < 1) {
    return Response.json(
      { error: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(
    { councils, reminders: totals.messages },
    {
      headers: {
        "Cache-Control":
          "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
      },
    },
  );
}
