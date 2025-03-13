import { getPhoneNumbersWhereCouncilBoston } from "./getPhoneNumbers";

describe.skip("getPhoneNumbers", () => {
  it("only gets numbers that are active", async () => {
    expect(await getPhoneNumbersWhereCouncilBoston()).toStrictEqual([]);
  });
});
