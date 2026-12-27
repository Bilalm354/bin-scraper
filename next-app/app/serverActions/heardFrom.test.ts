const mockReturning = jest.fn();
const mockSet = jest.fn(() => ({ where: () => ({ returning: mockReturning }) }));
jest.mock("@/db", () => ({ db: { update: () => ({ set: mockSet }) } }));

import { saveHeardFrom } from "./heardFrom";

describe("saveHeardFrom", () => {
  beforeEach(() => jest.clearAllMocks());

  it("saves a listed answer", async () => {
    mockReturning.mockResolvedValue([{ id: 1 }]);
    expect(await saveHeardFrom({ token: "t", answer: "friend" })).toEqual({ ok: true });
    expect(mockSet).toHaveBeenCalledWith({ heardFrom: "friend" });
  });

  it("fails when the token matches nobody", async () => {
    mockReturning.mockResolvedValue([]);
    expect(await saveHeardFrom({ token: "t", answer: "friend" })).toEqual({ ok: false });
  });

  it("refuses free text and missing tokens", async () => {
    expect(await saveHeardFrom({ token: "t", answer: "toString" })).toEqual({ ok: false });
    expect(await saveHeardFrom({ token: "", answer: "friend" })).toEqual({ ok: false });
    expect(mockSet).not.toHaveBeenCalled();
  });
});
