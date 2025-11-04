import { parsedEnvs } from "@/parsedEnvs";
import { insertUser } from "./insertUser";

describe.skip("insertUser", () => {
  it("inserts user", async () => {
    await insertUser({
      fullName: "full name",
      phone: "07123456789",
      emailAddress: "fake@email.com",
      houseNumber: 1,
      isActive: false,
      postcode: parsedEnvs.POSTCODE,
    });
  });
});
