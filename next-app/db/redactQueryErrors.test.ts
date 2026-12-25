import { inspect } from "node:util";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import type postgres from "postgres";
import { redactQueryErrors } from "./redactQueryErrors";
import { usersTable } from "./schema";

const PHONE = "447700900123";

/** A real drizzle instance over a Postgres client whose every query fails. */
function buildFailingDb() {
  const failure = () => {
    const rejected = Promise.reject(
      Object.assign(new Error("duplicate key value"), {
        code: "23505",
        detail: `Key (phone)=(${PHONE}) already exists.`,
      })
    );
    return Object.assign(rejected, { values: () => rejected });
  };
  const client = { options: { parsers: {}, serializers: {} }, unsafe: failure };
  return redactQueryErrors(
    drizzle({ client: client as unknown as postgres.Sql })
  );
}

describe("redactQueryErrors", () => {
  const db = buildFailingDb();
  const queries: Array<[string, () => PromiseLike<unknown>]> = [
    [
      "insert",
      () =>
        db
          .insert(usersTable)
          .values({ fullName: "Test Person", phone: PHONE })
          .returning({ id: usersTable.id }),
    ],
    [
      "select",
      () => db.select().from(usersTable).where(eq(usersTable.phone, PHONE)),
    ],
    [
      "update",
      () =>
        db
          .update(usersTable)
          .set({ isActive: true })
          .where(eq(usersTable.phone, PHONE)),
    ],
    [
      "delete",
      () => db.delete(usersTable).where(eq(usersTable.phone, PHONE)),
    ],
    [
      "execute",
      () => db.execute(sql`select 1 from users where phone = ${PHONE}`),
    ],
  ];

  it.each(queries)(
    "keeps query parameters out of %s errors",
    async (_name, run) => {
      const error = await Promise.resolve(run()).then(
        () => null,
        (e: unknown) => e
      );

      expect(error).toMatchObject({
        message: "duplicate key value",
        code: "23505",
      });
      expect(inspect(error, { depth: 10, showHidden: true })).not.toContain(
        PHONE
      );
    }
  );
});
