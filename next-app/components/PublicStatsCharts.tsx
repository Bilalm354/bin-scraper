"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  trimLeadingZeroMessages,
  type PublicStats,
  type PublicStatsPoint,
} from "@/lib/stats/publicStats";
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
    <div className="min-w-0 rounded-xl border border-border/70 bg-muted/60 px-2 py-3 text-center sm:px-3">
      <div className="text-xl font-bold tabular-nums tracking-tight sm:text-2xl">
        {nf.format(value)}
      </div>
      <div className="whitespace-nowrap text-[11px] font-medium text-muted-foreground sm:text-xs">
        {label}
      </div>
    </div>
  );
}

function GrowthChart({
  data,
  dataKey,
  label,
  unit,
}: {
  data: PublicStatsPoint[];
  dataKey: "users" | "messages";
  label: string;
  unit: string;
}) {
  const gradientId = `fill-${dataKey}`;
  return (
    <div className="rounded-xl border border-border/60 bg-muted/50 px-2 pt-3 pb-1.5">
      <div
        className="h-36 w-full sm:h-40"
        role="img"
        aria-label={`${label}: line chart by week`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 8, right: 16, left: -8, bottom: 0 }}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="hsl(var(--chart-1))"
                  stopOpacity={0.34}
                />
                <stop
                  offset="100%"
                  stopColor="hsl(var(--chart-1))"
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="hsl(var(--border))"
              strokeOpacity={0.55}
            />
            <XAxis
              dataKey="week"
              tickFormatter={(w: string) => formatWeek(w)}
              tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
              tickLine={false}
              axisLine={false}
              minTickGap={28}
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
              stroke="hsl(var(--chart-1))"
              strokeWidth={2.2}
              fill={`url(#${gradientId})`}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: "hsl(var(--card))" }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function PublicStatsCharts({ stats }: { stats: PublicStats }) {
  const { totals, series } = stats;
  const [activeTab, setActiveTab] = useState<"users" | "messages">("users");

  const trimmedMessages = trimLeadingZeroMessages(series);
  const messagesData =
    trimmedMessages.length > 1 ? trimmedMessages : series;
  const chartData = activeTab === "users" ? series : messagesData;

  return (
    <Card>
      <CardHeader className="px-5 pt-6 pb-4 sm:px-7">
        <CardTitle className="text-center text-xl font-bold tracking-tight">
          Bin Day so far
        </CardTitle>
        {totals.councils > 0 && (
          <p className="text-center text-xs text-muted-foreground">
            Active across {nf.format(totals.councils)} UK{" "}
            {totals.councils === 1 ? "council" : "councils"}
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-4 px-5 pb-6 sm:px-7">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <StatTile label="Households" value={totals.users} />
          <StatTile label="Texts sent" value={totals.messages} />
          <StatTile label="Bins reminded" value={totals.bins} />
        </div>
        {series.length > 1 && (
          <div className="space-y-3">
            <div
              role="tablist"
              aria-label="Growth metric"
              className="grid grid-cols-2 gap-1 rounded-xl border border-border/70 bg-background/70 p-1 dark:bg-[#070D19]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "users"}
                onClick={() => setActiveTab("users")}
                className={`h-8 rounded-lg text-xs transition-colors ${
                  activeTab === "users"
                    ? "bg-secondary font-semibold text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                    : "font-medium text-muted-foreground hover:text-foreground"
                }`}
              >
                Households
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "messages"}
                onClick={() => setActiveTab("messages")}
                className={`h-8 rounded-lg text-xs transition-colors ${
                  activeTab === "messages"
                    ? "bg-secondary font-semibold text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                    : "font-medium text-muted-foreground hover:text-foreground"
                }`}
              >
                Texts sent
              </button>
            </div>
            {chartData.length > 1 && (
              <GrowthChart
                data={chartData}
                dataKey={activeTab}
                label={
                  activeTab === "users"
                    ? "Households signed up"
                    : "Reminder texts sent"
                }
                unit={activeTab === "users" ? "households" : "texts"}
              />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
