import { insertUser } from "./insertUser";

describe.skip("insertUser", () => {
  it("inserts user", async () => {
    await insertUser({
      fullName: "full name",
      phone: "447478304740",
      emailAddress: "fake@email.com",
      houseNumber: "1",
      isActive: false,
      postcode: "PE21 8RG",
    });
  });
});
