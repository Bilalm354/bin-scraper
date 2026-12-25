import type {
  CouncilHolidays,
  HolidayChange,
  HolidayTable,
} from "@/lib/councils/councilFacts";
import { formatUkShortDate } from "@/lib/date/ukDate";

/** Changes shown before the rest are folded away. */
const VISIBLE_CHANGES = 4;

function ChangesTable({
  caption,
  changes,
}: {
  caption: string;
  changes: HolidayChange[];
}) {
  return (
    <table className="w-full table-fixed text-left text-[15px] tabular-nums">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="text-[13px] text-muted-foreground">
          <th scope="col" className="px-3.5 py-2.5 font-medium">
            Usual day
          </th>
          <th scope="col" className="px-3.5 py-2.5 font-medium">
            New day
          </th>
        </tr>
      </thead>
      <tbody>
        {changes.map((c) => (
          <tr key={`${c.usual}-${c.bins}`} className="border-t border-border">
            <th
              scope="row"
              className="px-3.5 py-2.5 align-top font-normal text-foreground/80"
            >
              {formatUkShortDate(c.usual)}
              {c.bins && (
                <span className="block text-[13px] text-muted-foreground">
                  {c.bins}
                </span>
              )}
            </th>
            <td className="px-3.5 py-2.5 align-top font-semibold text-foreground">
              {formatUkShortDate(c.revised)}
              {c.revisedTo && ` to ${formatUkShortDate(c.revisedTo)}`}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function AreaChanges({ title, table }: { title: string; table: HolidayTable }) {
  const caption = table.area ? `${title}: ${table.area}` : title;
  // Do not fold a single row away: the button would take as much space.
  const cut =
    table.changes.length > VISIBLE_CHANGES + 1
      ? VISIBLE_CHANGES
      : table.changes.length;
  const later = table.changes.slice(cut);

  return (
    <div className="space-y-2">
      {table.area && (
        <h3 className="text-sm font-semibold text-foreground">{table.area}</h3>
      )}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <ChangesTable caption={caption} changes={table.changes.slice(0, cut)} />
        {later.length > 0 && (
          <details className="group border-t border-border">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center text-sm font-medium text-blue-600 hover:underline dark:text-blue-300 [&::-webkit-details-marker]:hidden">
              <span className="group-open:hidden">
                Show {later.length} later changes
              </span>
              <span className="hidden group-open:inline">
                Hide later changes
              </span>
            </summary>
            <div className="border-t border-border">
              <ChangesTable caption={`${caption}, later`} changes={later} />
            </div>
          </details>
        )}
      </div>
    </div>
  );
}

export function CouncilHolidayChanges({
  holidays,
}: {
  holidays: CouncilHolidays;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold tracking-tight">{holidays.title}</h2>
      {holidays.tables.map((table) => (
        <AreaChanges
          key={table.area ?? "all"}
          title={holidays.title}
          table={table}
        />
      ))}
      {holidays.notes.map((note) => (
        <p key={note} className="text-[15px] leading-relaxed">
          {note}
        </p>
      ))}
    </section>
  );
}
