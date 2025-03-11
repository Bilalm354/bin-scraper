import { parsedEnvs } from "@/parsedEnvs";
import { insertUser } from "./insertUser";

describe.skip("insertUser", () => {
  it("inserts user", async () => {
    await insertUser({
      fullName: "full name",
      phone: parsedEnvs.PHONE_NUMBER!,
      emailAddress: "fake@email.com",
      houseNumber: 1,
      isActive: false,
      postcode: parsedEnvs.POSTCODE,
    });
  });
});
