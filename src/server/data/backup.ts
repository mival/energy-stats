import "server-only";
import { asc, inArray } from "drizzle-orm";
import type { CurrentUser } from "../auth/session";
import { db } from "../db/client";
import {
  advancePayments,
  invoices,
  meterPrices,
  meters,
  readingPhotos,
  readings,
} from "../db/schema";
import { placesOfUser } from "./queries";

/** Increase this number when the backup format changes. */
export const BACKUP_VERSION = 1;

/**
 * All data of the places of the user: meters, readings, prices and advance payments.
 * Photos are base64 text and only in the backup when `withPhotos` is true.
 * The backup does not contain users, members or passwords.
 */
export async function backupOfUser(user: CurrentUser, withPhotos: boolean) {
  const placeList = await placesOfUser(user);
  const placeIds = placeList.map((p) => p.id);
  const meterList = placeIds.length
    ? await db()
        .select()
        .from(meters)
        .where(inArray(meters.placeId, placeIds))
        .orderBy(asc(meters.position), asc(meters.id))
    : [];
  const meterIds = meterList.map((m) => m.id);
  const [readingList, priceList, advanceList, invoiceList] = meterIds.length
    ? await Promise.all([
        db()
          .select({
            id: readings.id,
            meterId: readings.meterId,
            readAt: readings.readAt,
            value: readings.value,
            valueLow: readings.valueLow,
            type: readings.type,
            oldMeterFinalValue: readings.oldMeterFinalValue,
            oldMeterFinalValueLow: readings.oldMeterFinalValueLow,
            source: readings.source,
            note: readings.note,
          })
          .from(readings)
          .where(inArray(readings.meterId, meterIds))
          .orderBy(asc(readings.readAt)),
        db()
          .select()
          .from(meterPrices)
          .where(inArray(meterPrices.meterId, meterIds))
          .orderBy(asc(meterPrices.validFrom)),
        db()
          .select()
          .from(advancePayments)
          .where(inArray(advancePayments.meterId, meterIds))
          .orderBy(asc(advancePayments.validFrom)),
        db()
          .select()
          .from(invoices)
          .where(inArray(invoices.meterId, meterIds))
          .orderBy(asc(invoices.periodFrom)),
      ])
    : [[], [], [], []];

  const photos = new Map<number, { contentType: string; data: string }>();
  const readingIds = readingList.map((r) => r.id);
  if (withPhotos && readingIds.length) {
    const rows = await db()
      .select()
      .from(readingPhotos)
      .where(inArray(readingPhotos.readingId, readingIds));
    for (const row of rows) {
      photos.set(row.readingId, {
        contentType: row.contentType,
        data: row.data.toString("base64"),
      });
    }
  }

  return {
    app: "energy-stats",
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    places: placeList.map((place) => ({
      name: place.name,
      address: place.address,
      currency: place.currency,
      readingIntervalDays: place.readingIntervalDays,
      meters: meterList
        .filter((m) => m.placeId === place.id)
        .map((m) => ({
          name: m.name,
          kind: m.kind,
          unit: m.unit,
          serialNumber: m.serialNumber,
          decimals: m.decimals,
          hassEntityId: m.hassEntityId,
          hassFactor: m.hassFactor,
          active: m.active,
          dualTariff: m.dualTariff,
          billingStartMonth: m.billingStartMonth,
          position: m.position,
          readings: readingList
            .filter((r) => r.meterId === m.id)
            .map(({ id, meterId: _meterId, ...r }) => ({
              ...r,
              readAt: r.readAt.toISOString(),
              ...(photos.has(id) ? { photo: photos.get(id) } : {}),
            })),
          prices: priceList
            .filter((p) => p.meterId === m.id)
            .map((p) => ({
              validFrom: p.validFrom,
              unitPrice: p.unitPrice,
              unitPriceLow: p.unitPriceLow,
              fixedPerMonth: p.fixedPerMonth,
              estimated: p.estimated,
            })),
          advancePayments: advanceList
            .filter((a) => a.meterId === m.id)
            .map((a) => ({
              validFrom: a.validFrom,
              perMonth: a.perMonth,
              estimated: a.estimated,
            })),
          invoices: invoiceList
            .filter((i) => i.meterId === m.id)
            .map((i) => ({
              periodFrom: i.periodFrom,
              periodTo: i.periodTo,
              consumption: i.consumption,
              total: i.total,
              advancesPaid: i.advancesPaid,
              note: i.note,
            })),
        })),
    })),
  };
}
