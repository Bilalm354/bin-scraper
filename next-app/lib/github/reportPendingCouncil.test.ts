import { reportPendingCouncil } from "./reportPendingCouncil";

describe("reportPendingCouncil", () => {
  const create = jest.fn().mockResolvedValue({ action: "created" });

  beforeEach(() => create.mockClear());

  it("opens one labelled issue per uncovered council", async () => {
    await reportPendingCouncil(
      {
        userId: 31,
        councilSlug: null,
        councilName: "Newry, Mourne and Down",
        reason: "not_covered",
      },
      create
    );

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Council needed: Newry, Mourne and Down",
        labels: ["council-request"],
        dedupKey: "council:newry-mourne-and-down",
      })
    );
    expect(create.mock.calls[0][0].commentBody).toContain("user ID 31");
  });

  it("uses the council slug when known and copes with no council at all", async () => {
    await reportPendingCouncil(
      { userId: 1, councilSlug: "leeds", councilName: "Leeds", reason: "needs_uprn" },
      create
    );
    await reportPendingCouncil(
      { userId: 2, councilSlug: null, councilName: null, reason: "not_covered" },
      create
    );

    expect(create.mock.calls[0][0].dedupKey).toBe("council:leeds");
    expect(create.mock.calls[1][0].dedupKey).toBe("council:unknown-council");
  });
});
