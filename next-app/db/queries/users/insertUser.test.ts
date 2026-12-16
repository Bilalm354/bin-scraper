const mockReturning = jest.fn();
const mockValues = jest.fn(() => ({ returning: mockReturning }));
const mockInsert: jest.Mock = jest.fn(() => ({ values: mockValues }));

jest.mock("../../index", () => ({
  db: {
    insert: (...args: unknown[]) => mockInsert(...args),
  },
}));

import { usersTable } from "../../schema";
import { insertUser } from "./insertUser";

describe("insertUser", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReturning.mockResolvedValue([{ id: 42 }]);
  });

  it("inserts a normalized user record and returns its id", async () => {
    const result = await insertUser({
      fullName: "Test Resident",
      phone: "447700900123",
      emailAddress: "fake@email.com",
      houseNumber: "1",
      isActive: false,
      postcode: "SW1A 1AA",
      councilSlug: "westminster",
      addressKey: "westminster:uprn:100001",
    });

    expect(mockInsert).toHaveBeenCalledWith(usersTable);
    expect(mockValues).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: "Test Resident",
        phone: "447700900123",
        emailAddress: "fake@email.com",
        houseNumber: "1",
        isActive: false,
        postcode: "SW1A 1AA",
        councilSlug: "westminster",
        addressKey: "westminster:uprn:100001",
      })
    );
    expect(mockReturning).toHaveBeenCalledWith({ id: usersTable.id });
    expect(result).toEqual({ id: 42 });
  });
});
