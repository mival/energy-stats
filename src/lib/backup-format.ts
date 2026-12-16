// The format of the JSON backup. The backup export writes it, the restore reads and checks it.
import { z } from "zod";

const number = z.number().finite();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = (max: number) => z.string().max(max);

const photoSchema = z.object({
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  data: z.string().max(10 * 1024 * 1024),
});

const readingSchema = z.object({
  readAt: z.iso.datetime({ offset: true }),
  value: number.min(0),
  valueLow: number.min(0).nullable().optional(),
  type: z.enum(["regular", "replacement"]),
  oldMeterFinalValue: number.nullable().optional(),
  oldMeterFinalValueLow: number.nullable().optional(),
  source: z
    .enum(["manual", "photo_device", "photo_server", "import", "hass"])
    .default("import"),
  note: text(2000).nullable().optional(),
  photo: photoSchema.optional(),
});

const meterSchema = z.object({
  name: text(200).min(1),
  kind: z.enum(["electricity", "gas", "water"]),
  unit: text(20).min(1),
  serialNumber: text(200).nullable().optional(),
  decimals: z.number().int().min(0).max(4).default(0),
  hassEntityId: text(200).nullable().optional(),
  hassFactor: number.positive().default(1),
  active: z.boolean().default(true),
  dualTariff: z.boolean().default(false),
  billingStartMonth: z.number().int().min(1).max(12).default(1),
  position: z.number().int().min(0).max(1000).default(0),
  readings: z.array(readingSchema).max(100_000).default([]),
  prices: z
    .array(
      z.object({
        validFrom: day,
        unitPrice: number.min(0),
        unitPriceLow: number.min(0).nullable().optional(),
        fixedPerMonth: number.min(0).default(0),
        estimated: z.boolean().default(false),
      }),
    )
    .max(1000)
    .default([]),
  advancePayments: z
    .array(
      z.object({
        validFrom: day,
        perMonth: number.min(0),
        estimated: z.boolean().default(false),
      }),
    )
    .max(1000)
    .default([]),
  invoices: z
    .array(
      z.object({
        periodFrom: day,
        periodTo: day,
        consumption: number.min(0).nullable().optional(),
        total: number.min(0),
        advancesPaid: number.min(0).nullable().optional(),
        note: text(500).nullable().optional(),
      }),
    )
    .max(1000)
    .default([]),
});

export const backupSchema = z.object({
  app: z.literal("energy-stats"),
  version: z.literal(1),
  places: z
    .array(
      z.object({
        name: text(200).min(1),
        address: text(500).nullable().optional(),
        currency: z
          .string()
          .regex(/^[A-Z]{3}$/)
          .default("CZK"),
        readingIntervalDays: z.number().int().min(0).max(366).default(30),
        meters: z.array(meterSchema).max(100).default([]),
      }),
    )
    .max(100),
});

export type Backup = z.infer<typeof backupSchema>;

/** Reads the text of a backup file. Returns null when it is not a valid backup. */
export function parseBackup(json: string): Backup | null {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  const result = backupSchema.safeParse(data);
  return result.success ? result.data : null;
}
