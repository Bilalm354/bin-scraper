import { getPublicStats } from "@/lib/stats/getPublicStats";

/**
 * The live council count, for other sites such as bilalminhas.com.
 * It returns only this number, which the homepage already shows.
 */
export async function GET(): Promise<Response> {
  const councils = (await getPublicStats())?.totals.councils ?? 0;
  if (councils < 1) {
    return Response.json(
      { error: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(
    { councils },
    {
      headers: {
        "Cache-Control":
          "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
      },
    },
  );
}
