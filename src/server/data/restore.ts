import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import type { Backup } from "@/lib/backup-format";
import type { CurrentUser } from "../auth/session";
import { db } from "../db/client";
import {
  advancePayments,
  invoices,
  meterPrices,
  meters,
  placeMembers,
  places,
  readingPhotos,
  readings,
} from "../db/schema";

const MAX_PHOTO_BYTES = 6 * 1024 * 1024;
const BATCH = 500;

function uniqueBy<T>(rows: T[], key: (row: T) => string): T[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const k = key(row);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export type RestoreMode = "new" | "merge";

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];

/** Finds a place of the user with the same name (case is ignored). */
async function samePlace(tx: Tx, user: CurrentUser, name: string) {
  const rows = await tx
    .select({ id: places.id })
    .from(places)
    .innerJoin(placeMembers, eq(placeMembers.placeId, places.id))
    .where(
      and(
        eq(placeMembers.userId, user.id),
        sql`lower(${places.name}) = lower(${name})`,
      ),
    )
    .orderBy(asc(places.id))
    .limit(1);
  return rows[0]?.id ?? null;
}

async function sameMeter(
  tx: Tx,
  placeId: number,
  name: string,
  kind: Backup["places"][number]["meters"][number]["kind"],
) {
  const rows = await tx
    .select({ id: meters.id })
    .from(meters)
    .where(
      and(
        eq(meters.placeId, placeId),
        eq(meters.kind, kind),
        sql`lower(${meters.name}) = lower(${name})`,
      ),
    )
    .orderBy(asc(meters.id))
    .limit(1);
  return rows[0]?.id ?? null;
}

/**
 * Restores a backup. Mode "new" creates all places as new places.
 * Mode "merge" adds the data to a place and a meter with the same name, and creates only the missing ones.
 * It never changes or deletes existing data. It skips a reading at a time that the meter already has,
 * a price or an advance payment from a day that the meter already has, and an invoice that is already there.
 * Returns the number of new places and new readings.
 */
export async function restoreBackup(
  user: CurrentUser,
  backup: Backup,
  mode: RestoreMode = "new",
) {
  let placeCount = 0;
  let readingCount = 0;
  await db().transaction(async (tx) => {
    for (const place of backup.places) {
      let placeId =
        mode === "merge" ? await samePlace(tx, user, place.name) : null;
      if (placeId === null) {
        const [newPlace] = await tx
          .insert(places)
          .values({
            name: place.name,
            address: place.address ?? null,
            currency: place.currency,
            readingIntervalDays: place.readingIntervalDays,
          })
          .returning({ id: places.id });
        await tx
          .insert(placeMembers)
          .values({ placeId: newPlace.id, userId: user.id });
        placeId = newPlace.id;
        placeCount++;
      }

      for (const meter of place.meters) {
        let meterId =
          mode === "merge"
            ? await sameMeter(tx, placeId, meter.name, meter.kind)
            : null;
        if (meterId === null) {
          const [newMeter] = await tx
            .insert(meters)
            .values({
              placeId,
              name: meter.name,
              kind: meter.kind,
              unit: meter.unit,
              serialNumber: meter.serialNumber ?? null,
              decimals: meter.decimals,
              hassEntityId: meter.hassEntityId ?? null,
              hassFactor: meter.hassFactor,
              active: meter.active,
              dualTariff: meter.dualTariff,
              billingStartMonth: meter.billingStartMonth,
              position: meter.position,
            })
            .returning({ id: meters.id });
          meterId = newMeter.id;
        }
        const id = meterId;

        // Times that the meter already has. A new meter has none.
        const known = new Set(
          (
            await tx
              .select({ readAt: readings.readAt })
              .from(readings)
              .where(eq(readings.meterId, id))
          ).map((r) => String(r.readAt.getTime())),
        );
        const list = uniqueBy(meter.readings, (r) =>
          String(new Date(r.readAt).getTime()),
        ).filter((r) => !known.has(String(new Date(r.readAt).getTime())));
        for (let i = 0; i < list.length; i += BATCH) {
          const part = list.slice(i, i + BATCH);
          const ids = await tx
            .insert(readings)
            .values(
              part.map((r) => ({
                meterId: id,
                readAt: new Date(r.readAt),
                value: r.value,
                valueLow: r.valueLow ?? null,
                type: r.type,
                oldMeterFinalValue: r.oldMeterFinalValue ?? null,
                oldMeterFinalValueLow: r.oldMeterFinalValueLow ?? null,
                source: r.source,
                note: r.note ?? null,
                createdById: user.id,
              })),
            )
            .returning({ id: readings.id });
          readingCount += ids.length;
          // Postgres returns the rows of a multi-row insert in the order of the values.
          for (const [j, r] of part.entries()) {
            if (!r.photo) continue;
            const data = Buffer.from(r.photo.data, "base64");
            if (data.length === 0 || data.length > MAX_PHOTO_BYTES) continue;
            await tx.insert(readingPhotos).values({
              readingId: ids[j].id,
              contentType: r.photo.contentType,
              data,
            });
          }
        }

        const prices = uniqueBy(meter.prices, (p) => p.validFrom);
        if (prices.length > 0) {
          await tx
            .insert(meterPrices)
            .values(
              prices.map((p) => ({
                meterId: id,
                validFrom: p.validFrom,
                unitPrice: p.unitPrice,
                unitPriceLow: p.unitPriceLow ?? null,
                fixedPerMonth: p.fixedPerMonth,
                estimated: p.estimated,
              })),
            )
            .onConflictDoNothing();
        }
        const advances = uniqueBy(meter.advancePayments, (a) => a.validFrom);
        if (advances.length > 0) {
          await tx
            .insert(advancePayments)
            .values(
              advances.map((a) => ({
                meterId: id,
                validFrom: a.validFrom,
                perMonth: a.perMonth,
                estimated: a.estimated,
              })),
            )
            .onConflictDoNothing();
        }
        const invoiceKey = (i: {
          periodFrom: string;
          periodTo: string;
          total: number;
        }) => `${i.periodFrom}/${i.periodTo}/${Number(i.total).toFixed(2)}`;
        const knownInvoices = new Set(
          (
            await tx
              .select({
                periodFrom: invoices.periodFrom,
                periodTo: invoices.periodTo,
                total: invoices.total,
              })
              .from(invoices)
              .where(eq(invoices.meterId, id))
          ).map(invoiceKey),
        );
        const newInvoices = uniqueBy(meter.invoices, invoiceKey).filter(
          (i) => !knownInvoices.has(invoiceKey(i)),
        );
        if (newInvoices.length > 0) {
          await tx.insert(invoices).values(
            newInvoices.map((i) => ({
              meterId: id,
              periodFrom: i.periodFrom,
              periodTo: i.periodTo,
              consumption: i.consumption ?? null,
              total: i.total,
              advancesPaid: i.advancesPaid ?? null,
              note: i.note ?? null,
            })),
          );
        }
      }
    }
  });
  return { places: placeCount, readings: readingCount };
}
