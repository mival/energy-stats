// Adds a demo place with three meters and two years of readings, for local work.
// The first user of the database becomes a member of the place.
// Usage: node --env-file=.env scripts/seed-demo.mjs
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

let query;
let close;
if (url.startsWith("pglite:")) {
  const { PGlite } = await import("@electric-sql/pglite");
  const client = new PGlite(url.slice("pglite:".length) || undefined);
  query = async (text, params) => (await client.query(text, params)).rows;
  close = () => client.close();
} else {
  const { default: postgres } = await import("postgres");
  const client = postgres(url, { max: 1 });
  query = (text, params) => client.unsafe(text, params);
  close = () => client.end();
}

const [user] = await query("select id from users order by id limit 1");
if (!user) {
  console.error(
    "No user. Run the migration with ADMIN_EMAIL and ADMIN_PASSWORD first.",
  );
  process.exit(1);
}
const [place] = await query(
  "insert into places (name, address) values ($1, $2) returning id",
  ["Demo house", "Example street 1"],
);
await query("insert into place_members (place_id, user_id) values ($1, $2)", [
  place.id,
  user.id,
]);

const meters = [
  {
    kind: "electricity",
    name: "Electricity",
    unit: "kWh",
    start: 10000,
    perDay: 9,
    winter: 0.5,
  },
  {
    kind: "gas",
    name: "Gas",
    unit: "m³",
    start: 2000,
    perDay: 2.2,
    winter: 1.6,
  },
  {
    kind: "water",
    name: "Water",
    unit: "m³",
    start: 300,
    perDay: 0.35,
    winter: 0,
  },
];
const days = 730;
const start = new Date();
start.setDate(start.getDate() - days);
for (const [position, m] of meters.entries()) {
  const [meter] = await query(
    "insert into meters (place_id, kind, name, unit, position) values ($1, $2, $3, $4, $5) returning id",
    [place.id, m.kind, m.name, m.unit, position],
  );
  let value = m.start;
  for (let day = 0; day <= days; day += 14 + Math.floor(Math.random() * 20)) {
    const date = new Date(start);
    date.setDate(date.getDate() + day);
    date.setHours(8 + Math.floor(Math.random() * 10), 0, 0, 0);
    await query(
      "insert into readings (meter_id, read_at, value, source) values ($1, $2, $3, 'import')",
      [meter.id, date.toISOString(), Math.round(value * 10) / 10],
    );
    const season = Math.cos(((date.getMonth() + 0.5) / 12) * 2 * Math.PI); // 1 in winter
    const next = 14 + Math.floor(Math.random() * 20);
    const factor = Math.max(0.15, 1 + m.winter * season);
    value += next * m.perDay * factor * (0.85 + Math.random() * 0.3);
  }
}
console.log(`Demo place ${place.id}: created.`);
await close();
