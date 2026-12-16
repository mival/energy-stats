import { relations, sql } from "drizzle-orm";
import {
  boolean,
  customType,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (value) => Buffer.from(value),
});

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const meterKind = pgEnum("meter_kind", ["electricity", "gas", "water"]);
export const readingSource = pgEnum("reading_source", [
  "manual",
  "photo_device",
  "photo_server",
  "import",
  "hass",
]);
export const readingType = pgEnum("reading_type", ["regular", "replacement"]);

export const users = pgTable(
  "users",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    email: text().notNull(),
    name: text().notNull(),
    passwordHash: text().notNull(),
    isAdmin: boolean().notNull().default(false),
    locale: text().notNull().default("cs"),
    // Email reminders of due readings. They work only when SMTP is set.
    emailReminders: boolean().notNull().default(true),
    // Random WebAuthn user handle (base64url). The app makes it at the first passkey.
    passkeyUserId: text().unique(),
    ...timestamps,
  },
  (t) => [uniqueIndex("users_email_unique").on(sql`lower(${t.email})`)],
);

export const sessions = pgTable(
  "sessions",
  {
    // SHA-256 of the cookie token. The database never holds the token itself.
    id: text().primaryKey(),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // Last time the user confirmed the identity again (password or passkey) in this session.
    reauthAt: timestamp({ withTimezone: true }),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const places = pgTable("places", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: text().notNull(),
  address: text(),
  // ISO 4217 code for prices and advance payments.
  currency: text().notNull().default("CZK"),
  // Days between readings. The overview marks a meter when its reading is due. 0 = no reminder.
  readingIntervalDays: integer().notNull().default(30),
  // Location for the weather normalization. Optional, used only with WEATHER_ENABLED.
  latitude: numeric({ precision: 8, scale: 5, mode: "number" }),
  longitude: numeric({ precision: 8, scale: 5, mode: "number" }),
  ...timestamps,
});

export const placeMembers = pgTable(
  "place_members",
  {
    placeId: integer()
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.placeId, t.userId] }),
    index("place_members_user_idx").on(t.userId),
  ],
);

export const meters = pgTable(
  "meters",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    placeId: integer()
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    kind: meterKind().notNull(),
    name: text().notNull(),
    unit: text().notNull(),
    serialNumber: text(),
    // Number of decimal places on the meter display. The OCR prompt uses it.
    decimals: integer().notNull().default(0),
    // Home Assistant entity for the comparison. It must have long-term statistics.
    hassEntityId: text(),
    // Units of the entity for one unit of the meter. Example: 10.75 kWh for 1 m³ of gas.
    hassFactor: numeric({ precision: 12, scale: 4, mode: "number" })
      .notNull()
      .default(1),
    active: boolean().notNull().default(true),
    // Two-tariff electricity meter: a high (VT) and a low (NT) register.
    dualTariff: boolean().notNull().default(false),
    // First month of the billing year of the supplier. 1 = January (calendar year).
    billingStartMonth: integer().notNull().default(1),
    // Time of the last email reminder about this meter.
    reminderSentAt: timestamp({ withTimezone: true }),
    position: integer().notNull().default(0),
    ...timestamps,
  },
  (t) => [index("meters_place_idx").on(t.placeId)],
);

export const readings = pgTable(
  "readings",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    meterId: integer()
      .notNull()
      .references(() => meters.id, { onDelete: "cascade" }),
    readAt: timestamp({ withTimezone: true }).notNull(),
    value: numeric({ precision: 16, scale: 4, mode: "number" }).notNull(),
    type: readingType().notNull().default("regular"),
    // For a replacement: the last value of the old meter. "value" is the first value of the new meter.
    oldMeterFinalValue: numeric({ precision: 16, scale: 4, mode: "number" }),
    // Low tariff (NT) register of a two-tariff meter. "value" is then the high tariff (VT).
    valueLow: numeric({ precision: 16, scale: 4, mode: "number" }),
    oldMeterFinalValueLow: numeric({ precision: 16, scale: 4, mode: "number" }),
    source: readingSource().notNull().default("manual"),
    note: text(),
    createdById: integer().references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [uniqueIndex("readings_meter_read_at_unique").on(t.meterId, t.readAt)],
);

export const readingPhotos = pgTable("reading_photos", {
  readingId: integer()
    .primaryKey()
    .references(() => readings.id, { onDelete: "cascade" }),
  contentType: text().notNull(),
  data: bytea().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

// Price of a meter from a date. The newest row with validFrom <= day is the price for that day.
export const meterPrices = pgTable(
  "meter_prices",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    meterId: integer()
      .notNull()
      .references(() => meters.id, { onDelete: "cascade" }),
    validFrom: date({ mode: "string" }).notNull(),
    // Price of one unit (kWh, m³), with tax.
    unitPrice: numeric({ precision: 12, scale: 4, mode: "number" }).notNull(),
    // Price of one unit in the low tariff (NT). Null = the same as unitPrice.
    unitPriceLow: numeric({ precision: 12, scale: 4, mode: "number" }),
    // Fixed fees for one month, with tax.
    fixedPerMonth: numeric({ precision: 12, scale: 2, mode: "number" })
      .notNull()
      .default(0),
    // True when the user is not sure about the price.
    estimated: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("meter_prices_meter_from_unique").on(t.meterId, t.validFrom),
  ],
);

// Monthly advance payment to the supplier from a date.
export const advancePayments = pgTable(
  "advance_payments",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    meterId: integer()
      .notNull()
      .references(() => meters.id, { onDelete: "cascade" }),
    validFrom: date({ mode: "string" }).notNull(),
    perMonth: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    // True when the user is not sure about the amount.
    estimated: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("advance_payments_meter_from_unique").on(
      t.meterId,
      t.validFrom,
    ),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  memberships: many(placeMembers),
}));

export const placesRelations = relations(places, ({ many }) => ({
  members: many(placeMembers),
  meters: many(meters),
}));

export const placeMembersRelations = relations(placeMembers, ({ one }) => ({
  place: one(places, {
    fields: [placeMembers.placeId],
    references: [places.id],
  }),
  user: one(users, { fields: [placeMembers.userId], references: [users.id] }),
}));

export const metersRelations = relations(meters, ({ one, many }) => ({
  place: one(places, { fields: [meters.placeId], references: [places.id] }),
  readings: many(readings),
}));

export const readingsRelations = relations(readings, ({ one }) => ({
  meter: one(meters, { fields: [readings.meterId], references: [meters.id] }),
  photo: one(readingPhotos, {
    fields: [readings.id],
    references: [readingPhotos.readingId],
  }),
}));

// Passkeys (WebAuthn credentials) for login without a password.
export const passkeys = pgTable(
  "passkeys",
  {
    // Credential ID, base64url.
    id: text().primaryKey(),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // COSE public key. Post-quantum keys can have some kilobytes, so the column has no size limit.
    publicKey: bytea().notNull(),
    counter: integer().notNull().default(0),
    deviceType: text().notNull(),
    backedUp: boolean().notNull(),
    transports: text().array().notNull().default(sql`'{}'::text[]`),
    aaguid: text().notNull(),
    name: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index("passkeys_user_idx").on(t.userId)],
);

// WebAuthn challenges. Each challenge is valid for one use and for 5 minutes.
export const authChallenges = pgTable("auth_challenges", {
  // SHA-256 of the token in the cookie.
  id: text().primaryKey(),
  challenge: text().notNull(),
  // Set for a registration (the user is logged in). Null for a login.
  userId: integer().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
});

// Web push subscriptions: one for each device of a user that allows notifications.
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    endpoint: text().notNull().unique(),
    p256dh: text().notNull(),
    auth: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.userId)],
);

// A real invoice of the supplier, to compare with the calculation of the app.
export const invoices = pgTable(
  "invoices",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    meterId: integer()
      .notNull()
      .references(() => meters.id, { onDelete: "cascade" }),
    // First and last day of the invoice period, both included.
    periodFrom: date({ mode: "string" }).notNull(),
    periodTo: date({ mode: "string" }).notNull(),
    // Consumption on the invoice, in the unit of the meter. Null = not known.
    consumption: numeric({ precision: 14, scale: 3, mode: "number" }),
    // Total cost of the period with tax.
    total: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    // Advance payments of the period. Null = not known.
    advancesPaid: numeric({ precision: 12, scale: 2, mode: "number" }),
    note: text(),
    ...timestamps,
  },
  (t) => [index("invoices_meter_idx").on(t.meterId, t.periodFrom)],
);

// Cache of daily mean temperatures from Open-Meteo. The location is the rounded "lat,lon".
export const weatherDays = pgTable(
  "weather_days",
  {
    location: text().notNull(),
    day: date({ mode: "string" }).notNull(),
    tempMean: numeric({ precision: 5, scale: 2, mode: "number" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.location, t.day] })],
);

export type User = typeof users.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type Passkey = typeof passkeys.$inferSelect;
export type Place = typeof places.$inferSelect;
export type Meter = typeof meters.$inferSelect;
export type Reading = typeof readings.$inferSelect;
export type MeterPrice = typeof meterPrices.$inferSelect;
export type AdvancePayment = typeof advancePayments.$inferSelect;
export type MeterKind = (typeof meterKind.enumValues)[number];
export type ReadingSource = (typeof readingSource.enumValues)[number];
