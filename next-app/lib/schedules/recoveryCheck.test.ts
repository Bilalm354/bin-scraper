import { shouldAutoCloseCouncilIssue } from "./recoveryCheck";

describe("shouldAutoCloseCouncilIssue", () => {
  it("returns true when single active address has 2 consecutive ok runs", () => {
    expect(
      shouldAutoCloseCouncilIssue(
        ["croydon:uprn:100"],
        [
          { addressKey: "croydon:uprn:100", status: "ok" },
          { addressKey: "croydon:uprn:100", status: "ok" },
          { addressKey: "croydon:uprn:100", status: "anomaly" },
        ]
      )
    ).toBe(true);
  });

  it("returns false when latest 2 runs contain a failure", () => {
    expect(
      shouldAutoCloseCouncilIssue(
        ["rochdale:uprn:200"],
        [
          { addressKey: "rochdale:uprn:200", status: "ok" },
          { addressKey: "rochdale:uprn:200", status: "failed" },
          { addressKey: "rochdale:uprn:200", status: "ok" },
        ]
      )
    ).toBe(false);
  });

  it("returns false when only 1 ok run exists", () => {
    expect(
      shouldAutoCloseCouncilIssue(
        ["leicester:uprn:300"],
        [{ addressKey: "leicester:uprn:300", status: "ok" }]
      )
    ).toBe(false);
  });

  it("requires all active addresses in a multi-address council to have 2 ok runs", () => {
    expect(
      shouldAutoCloseCouncilIssue(
        ["boston:a", "boston:b"],
        [
          { addressKey: "boston:a", status: "ok" },
          { addressKey: "boston:a", status: "ok" },
          { addressKey: "boston:b", status: "ok" },
        ]
      )
    ).toBe(false);

    expect(
      shouldAutoCloseCouncilIssue(
        ["boston:a", "boston:b"],
        [
          { addressKey: "boston:a", status: "ok" },
          { addressKey: "boston:a", status: "ok" },
          { addressKey: "boston:b", status: "ok" },
          { addressKey: "boston:b", status: "ok" },
        ]
      )
    ).toBe(true);
  });

  it("returns false when activeAddressKeys is empty", () => {
    expect(
      shouldAutoCloseCouncilIssue([], [{ addressKey: "x", status: "ok" }])
    ).toBe(false);
  });
});
