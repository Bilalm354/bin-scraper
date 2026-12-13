"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PublicStats, PublicStatsPoint } from "@/lib/stats/publicStats";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

const nf = new Intl.NumberFormat("en-GB");

function formatWeek(week: string, withYear = false): string {
  return new Date(`${week}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border bg-card p-4 text-center">
      <div className="text-2xl font-semibold tabular-nums">
        {nf.format(value)}
      </div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

function GrowthChart({
  data,
  dataKey,
  title,
  unit,
}: {
  data: PublicStatsPoint[];
  dataKey: "users" | "messages";
  title: string;
  unit: string;
}) {
  const gradientId = `fill-${dataKey}`;
  return (
    <figure className="space-y-2">
      <figcaption className="text-sm font-medium">{title}</figcaption>
      <div
        className="h-40 w-full"
        role="img"
        aria-label={`${title}: line chart by week`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="hsl(var(--primary))"
                  stopOpacity={0.3}
                />
                <stop
                  offset="100%"
                  stopColor="hsl(var(--primary))"
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
            <XAxis
              dataKey="week"
              tickFormatter={(w: string) => formatWeek(w)}
              tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
              tickLine={false}
              axisLine={false}
              minTickGap={24}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
              tickLine={false}
              axisLine={false}
              width={36}
            />
            <Tooltip
              cursor={{
                stroke: "hsl(var(--muted-foreground))",
                strokeDasharray: "3 3",
              }}
              contentStyle={{
                background: "hsl(var(--popover))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "var(--radius)",
                color: "hsl(var(--popover-foreground))",
                fontSize: 12,
              }}
              labelFormatter={(w) => `Week of ${formatWeek(String(w), true)}`}
              itemStyle={{ color: "hsl(var(--popover-foreground))" }}
              separator=""
              formatter={(v) => [`${nf.format(Number(v))} ${unit}`, ""]}
            />
            <Area
              type="monotone"
              dataKey={dataKey}
              stroke="hsl(var(--primary))"
              strokeWidth={2}
              fill={`url(#${gradientId})`}
              activeDot={{ r: 4, strokeWidth: 2, stroke: "hsl(var(--card))" }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

export function PublicStatsCharts({ stats }: { stats: PublicStats }) {
  const { totals, series } = stats;
  return (
    <Card className="py-4 px-8 rounded-lg shadow-lg">
      <CardHeader>
        <CardTitle className="text-center text-2xl font-semibold">
          Bin Day so far
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-3 gap-3">
          <StatTile label="Households" value={totals.users} />
          <StatTile label="Texts sent" value={totals.messages} />
          <StatTile label="Bins reminded" value={totals.bins} />
        </div>
        {series.length > 1 && (
          <>
            <GrowthChart
              data={series}
              dataKey="users"
              title="Households signed up"
              unit="households"
            />
            <GrowthChart
              data={series}
              dataKey="messages"
              title="Reminder texts sent"
              unit="texts"
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}
