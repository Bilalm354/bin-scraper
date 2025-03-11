import { expect } from "@playwright/test";
import { config } from "dotenv";
import { getStHelensDatesMessage } from "./getStHelensDatesMessage";
config({ path: ".env" });

describe("", () => {
  it("should work", async () => {
    expect(
      await getStHelensDatesMessage(process.env.ST_HELENS_POST_CODE!)
    ).toBe(
      "Your next collection day is Wednesday 12th March. Please present your Recycling on the kerbside or collection point by 6.30am."
    );
  }, 30000);
});
