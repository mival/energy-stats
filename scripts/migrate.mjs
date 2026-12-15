// Runs the database migrations. Creates the first admin user when no user exists.
// Usage: node scripts/migrate.mjs
// Environment: DATABASE_URL, and optionally ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME.
import { randomBytes, scrypt } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.join(here, "..", "drizzle");
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

let query;
let close;
if (url.startsWith("pglite:")) {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dataDir = url.slice("pglite:".length) || undefined;
  if (dataDir)
    (await import("node:fs")).mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  await migrate(drizzle({ client }), { migrationsFolder });
  query = async (text, params) => (await client.query(text, params)).rows;
  close = () => client.close();
} else {
  const { default: postgres } = await import("postgres");
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const { migrate } = await import("drizzle-orm/postgres-js/migrator");
  const client = postgres(url, { max: 1, onnotice: () => {} });
  await migrate(drizzle({ client }), { migrationsFolder });
  query = (text, params) => client.unsafe(text, params);
  close = () => client.end();
}
console.log("Migrations: done.");

const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
const [{ count }] = await query("select count(*)::int as count from users");
if (count === 0 && email && password) {
  const salt = randomBytes(16);
  const key = await new Promise((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      (e, k) => (e ? reject(e) : resolve(k)),
    ),
  );
  const hash = [
    "scrypt",
    16384,
    8,
    1,
    salt.toString("base64"),
    key.toString("base64"),
  ].join("$");
  await query(
    "insert into users (email, name, password_hash, is_admin) values ($1, $2, $3, true)",
    [email, process.env.ADMIN_NAME || email, hash],
  );
  console.log(`Admin user ${email}: created.`);
} else if (count === 0) {
  console.warn(
    "No users. Set ADMIN_EMAIL and ADMIN_PASSWORD and run the migration again.",
  );
}
await close();
