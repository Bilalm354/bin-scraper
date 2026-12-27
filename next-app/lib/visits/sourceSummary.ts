export interface SourceSummaryRow {
  source: string;
  visits: number;
  signUps: number;
}

/** Joins visit counts with the source saved on each new user, busiest first. */
export function summariseSources(
  visits: { source: string; visits: number }[],
  signUpSources: (string | null)[]
): SourceSummaryRow[] {
  const rows = new Map<string, SourceSummaryRow>();
  const rowFor = (source: string) => {
    const row = rows.get(source) ?? { source, visits: 0, signUps: 0 };
    rows.set(source, row);
    return row;
  };
  for (const v of visits) rowFor(v.source).visits += v.visits;
  for (const source of signUpSources) if (source) rowFor(source).signUps += 1;
  return [...rows.values()].sort(
    (a, b) => b.signUps - a.signUps || b.visits - a.visits
  );
}
