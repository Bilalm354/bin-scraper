import { DrizzleQueryError } from "drizzle-orm/errors";

interface PreparedQuery {
  execute: (...args: unknown[]) => Promise<unknown>;
}

interface QuerySession {
  prepareQuery: (...args: unknown[]) => PreparedQuery;
}

/**
 * Since drizzle-orm 0.44, failed queries throw a DrizzleQueryError whose
 * message and `params` hold the query parameters (names, phones, postcodes).
 * Returns an error with only the driver message and Postgres error code.
 */
export function toSafeQueryError(error: unknown): unknown {
  if (!(error instanceof DrizzleQueryError)) return error;
  const cause = error.cause as (Error & { code?: unknown }) | undefined;
  const safe = new Error(cause?.message || "Database query failed");
  safe.name = "DatabaseError";
  return Object.assign(safe, { code: cause?.code });
}

/**
 * Makes every query on this database throw redacted errors, so no caller (or
 * uncaught error) can log personal data. Does not cover `db.transaction()`,
 * which creates its own session.
 */
export function redactQueryErrors<T extends object>(db: T): T {
  const { session } = db as unknown as { session: QuerySession };
  const prepareQuery = session.prepareQuery.bind(session);
  session.prepareQuery = (...args) => {
    const prepared = prepareQuery(...args);
    const execute = prepared.execute.bind(prepared);
    prepared.execute = async (...executeArgs) => {
      try {
        return await execute(...executeArgs);
      } catch (error) {
        throw toSafeQueryError(error);
      }
    };
    return prepared;
  };
  return db;
}
