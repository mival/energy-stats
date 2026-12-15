import "server-only";
import { mkdirSync } from "node:fs";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../env";
import * as schema from "./schema";

function connect() {
  const url = env().DATABASE_URL;
  if (url.startsWith("pglite:")) {
    // Local work without Docker: PGlite keeps an embedded Postgres in a folder.
    const dataDir = url.slice("pglite:".length) || undefined;
    if (dataDir) mkdirSync(dataDir, { recursive: true });
    return drizzlePglite({
      connection: { dataDir },
      schema,
      casing: "snake_case",
    });
  }
  const client = postgres(url, { max: 10 });
  return drizzlePostgres({ client, schema, casing: "snake_case" });
}

export type Db = ReturnType<typeof drizzlePostgres<typeof schema>>;

const globalForDb = globalThis as unknown as { db?: Db };

export function db(): Db {
  if (!globalForDb.db) {
    // The two drivers have the same query API. The cast keeps one type for the app.
    globalForDb.db = connect() as unknown as Db;
  }
  return globalForDb.db;
}
