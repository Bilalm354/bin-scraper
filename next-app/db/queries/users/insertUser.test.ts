import { insertUser } from "./insertUser";

describe.skip("insertUser", () => {
  it("inserts user", async () => {
    await insertUser({
      fullName: "full name",
      phone: "447700900999",
      emailAddress: "fake@email.com",
      houseNumber: "1",
      isActive: false,
      postcode: "SW1A 1AA",
    });
  });
});
