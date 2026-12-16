export interface SyncRunStatusRow {
  addressKey: string;
  status: string;
}

export function shouldAutoCloseCouncilIssue(
  activeAddressKeys: string[],
  recentRunsDesc: SyncRunStatusRow[],
  requiredConsecutiveOk = 2
): boolean {
  if (activeAddressKeys.length === 0 || requiredConsecutiveOk <= 0) {
    return false;
  }

  const uniqueKeys = Array.from(new Set(activeAddressKeys.filter(Boolean)));
  if (uniqueKeys.length === 0) {
    return false;
  }

  for (const addressKey of uniqueKeys) {
    const runsForAddress = recentRunsDesc
      .filter((run) => run.addressKey === addressKey)
      .slice(0, requiredConsecutiveOk);

    if (runsForAddress.length < requiredConsecutiveOk) {
      return false;
    }

    if (!runsForAddress.every((run) => run.status === "ok")) {
      return false;
    }
  }

  return true;
}
