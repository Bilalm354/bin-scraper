import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { SourceSummaryRow } from "@/lib/visits/sourceSummary";
import { sourceLabel } from "@/lib/visits/visitSource";

export interface AdminVisitRow {
  id: number;
  source: string;
  referrerHost: string | null;
  landingPath: string;
  device: string;
  createdAt: string;
}

export function AdminVisitSources({
  sources,
  recentVisits,
}: {
  sources: SourceSummaryRow[];
  recentVisits: AdminVisitRow[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>How People Find Us (30 days)</CardTitle>
        <CardDescription>
          Counted from 27 Dec 2026. Your own visits are left out while you are
          signed in here.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        {sources.length === 0 ? (
          <p className="text-sm text-muted-foreground">No visits yet.</p>
        ) : (
          <table className="w-full self-start text-left text-sm">
            <thead>
              <tr className="border-b text-xs uppercase text-muted-foreground">
                <th className="py-2 pr-3">Source</th>
                <th className="py-2 pr-3 text-right">Visits</th>
                <th className="py-2 text-right">Sign-ups</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.source} className="border-b last:border-none">
                  <td className="py-2 pr-3">{sourceLabel(s.source)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {s.visits}
                  </td>
                  <td className="py-2 text-right font-semibold tabular-nums">
                    {s.signUps}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {recentVisits.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Latest visits</h3>
            {recentVisits.map((v) => (
              <div key={v.id} className="rounded border px-3 py-2 text-xs">
                <p className="font-medium">
                  {sourceLabel(v.source)} · {v.landingPath}
                </p>
                <p className="break-words text-muted-foreground">
                  {v.createdAt.slice(0, 16).replace("T", " ")} UTC · {v.device}
                  {v.referrerHost ? ` · from ${v.referrerHost}` : ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
