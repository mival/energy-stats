import "server-only";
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

/**
 * Restores a backup as new places of the user. It does not change or delete existing data.
 * It skips a second reading of a meter at the same time and a second price from the same day.
 * Returns the number of places and readings.
 */
export async function restoreBackup(user: CurrentUser, backup: Backup) {
  let placeCount = 0;
  let readingCount = 0;
  await db().transaction(async (tx) => {
    for (const place of backup.places) {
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
      placeCount++;

      for (const meter of place.meters) {
        const [newMeter] = await tx
          .insert(meters)
          .values({
            placeId: newPlace.id,
            name: meter.name,
            kind: meter.kind,
            unit: meter.unit,
            serialNumber: meter.serialNumber ?? null,
            decimals: meter.decimals,
            hassEntityId: meter.hassEntityId ?? null,
            active: meter.active,
            dualTariff: meter.dualTariff,
            billingStartMonth: meter.billingStartMonth,
            position: meter.position,
          })
          .returning({ id: meters.id });

        const list = uniqueBy(meter.readings, (r) =>
          String(new Date(r.readAt).getTime()),
        );
        for (let i = 0; i < list.length; i += BATCH) {
          const part = list.slice(i, i + BATCH);
          const ids = await tx
            .insert(readings)
            .values(
              part.map((r) => ({
                meterId: newMeter.id,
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
          await tx.insert(meterPrices).values(
            prices.map((p) => ({
              meterId: newMeter.id,
              validFrom: p.validFrom,
              unitPrice: p.unitPrice,
              unitPriceLow: p.unitPriceLow ?? null,
              fixedPerMonth: p.fixedPerMonth,
            })),
          );
        }
        const advances = uniqueBy(meter.advancePayments, (a) => a.validFrom);
        if (advances.length > 0) {
          await tx.insert(advancePayments).values(
            advances.map((a) => ({
              meterId: newMeter.id,
              validFrom: a.validFrom,
              perMonth: a.perMonth,
            })),
          );
        }
        if (meter.invoices.length > 0) {
          await tx.insert(invoices).values(
            meter.invoices.map((i) => ({
              meterId: newMeter.id,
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
