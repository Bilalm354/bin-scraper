const mockSelect = jest.fn();
const mockValues = jest.fn();
jest.mock("@/db", () => ({
  db: {
    select: () => mockSelect(),
    insert: () => ({ values: mockValues }),
  },
}));

const mockAlert = jest.fn();
jest.mock("@/functions/discord/postToAlertsChannel", () => ({
  postToAlertsChannel: (...args: unknown[]) => mockAlert(...args),
}));

jest.mock("./otpLimits", () => ({
  countRecentOtps: async () => ({ lastHour: 4, lastDay: 9 }),
}));

import {
  BLOCK_ALERT_THRESHOLD,
  MAX_BLOCKS_SAVED_PER_HOUR,
  recordBotCheckBlock,
} from "./botCheckBlocks";

describe("recordBotCheckBlock", () => {
  beforeEach(() => jest.clearAllMocks());

  const blockWith = (alreadyThisHour: number) => {
    mockSelect.mockReturnValue({
      from: () => ({ where: async () => [{ value: alreadyThisHour }] }),
    });
    return recordBotCheckBlock();
  };

  it("alerts once, on the block that reaches the threshold", async () => {
    await blockWith(BLOCK_ALERT_THRESHOLD - 2);
    expect(mockAlert).not.toHaveBeenCalled();

    await blockWith(BLOCK_ALERT_THRESHOLD - 1);
    await blockWith(BLOCK_ALERT_THRESHOLD);
    expect(mockAlert).toHaveBeenCalledTimes(1);
    expect(mockAlert.mock.calls[0][0].summary).toContain("4 got through");
    expect(mockValues).toHaveBeenCalledTimes(3);
  });

  it("stops saving rows during a flood", async () => {
    await blockWith(MAX_BLOCKS_SAVED_PER_HOUR);
    expect(mockValues).not.toHaveBeenCalled();
    expect(mockAlert).not.toHaveBeenCalled();
  });
});
