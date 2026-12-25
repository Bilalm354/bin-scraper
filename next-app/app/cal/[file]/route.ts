import { loadCalendarFeed } from "@/lib/calendar/calendarFeed";

export const dynamic = "force-dynamic";

// Never cached, so a reset or deleted link stops working straight away.
const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> }
) {
  const { file } = await params;
  const calendar = await loadCalendarFeed(file);

  if (calendar === null) {
    return new Response("Calendar not found", {
      status: 404,
      headers: PRIVATE_HEADERS,
    });
  }

  return new Response(calendar, {
    headers: {
      ...PRIVATE_HEADERS,
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="bin-day.ics"',
    },
  });
}
