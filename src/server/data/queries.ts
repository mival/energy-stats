import "server-only";
import { asc, desc, eq, inArray } from "drizzle-orm";
import type { ReadingPoint } from "@/lib/consumption";
import type { CurrentUser } from "../auth/session";
import { db } from "../db/client";
import {
  advancePayments,
  invoices,
  meterPrices,
  meters,
  passkeys,
  placeMembers,
  places,
  readingPhotos,
  readings,
  users,
} from "../db/schema";

export async function placesOfUser(user: CurrentUser) {
  return db()
    .select({
      id: places.id,
      name: places.name,
      address: places.address,
      currency: places.currency,
      readingIntervalDays: places.readingIntervalDays,
    })
    .from(places)
    .innerJoin(placeMembers, eq(placeMembers.placeId, places.id))
    .where(eq(placeMembers.userId, user.id))
    .orderBy(asc(places.name));
}

export async function metersOfPlaces(placeIds: number[]) {
  if (placeIds.length === 0) return [];
  return db()
    .select()
    .from(meters)
    .where(inArray(meters.placeId, placeIds))
    .orderBy(asc(meters.position), asc(meters.id));
}

export async function membersOfPlace(placeId: number) {
  return db()
    .select({ id: users.id, name: users.name, email: users.email })
    .from(placeMembers)
    .innerJoin(users, eq(users.id, placeMembers.userId))
    .where(eq(placeMembers.placeId, placeId))
    .orderBy(asc(users.name));
}

export async function readingsOfMeter(meterId: number) {
  return db()
    .select({
      id: readings.id,
      readAt: readings.readAt,
      value: readings.value,
      type: readings.type,
      oldMeterFinalValue: readings.oldMeterFinalValue,
      valueLow: readings.valueLow,
      oldMeterFinalValueLow: readings.oldMeterFinalValueLow,
      source: readings.source,
      note: readings.note,
      hasPhoto: readingPhotos.readingId,
    })
    .from(readings)
    .leftJoin(readingPhotos, eq(readingPhotos.readingId, readings.id))
    .where(eq(readings.meterId, meterId))
    .orderBy(asc(readings.readAt));
}

/** The last two readings of each meter, for the overview. */
export async function latestReadings(meterIds: number[]) {
  if (meterIds.length === 0) return new Map<number, ReadingPoint[]>();
  const rows = await db()
    .select({
      meterId: readings.meterId,
      readAt: readings.readAt,
      value: readings.value,
      type: readings.type,
      oldMeterFinalValue: readings.oldMeterFinalValue,
      valueLow: readings.valueLow,
      oldMeterFinalValueLow: readings.oldMeterFinalValueLow,
    })
    .from(readings)
    .where(inArray(readings.meterId, meterIds))
    .orderBy(desc(readings.readAt));
  const map = new Map<number, ReadingPoint[]>();
  for (const row of rows) {
    const list = map.get(row.meterId) ?? [];
    if (list.length < 2) list.push(row);
    map.set(row.meterId, list);
  }
  return map;
}

export async function readingPointsOfMeter(
  meterId: number,
): Promise<ReadingPoint[]> {
  return db()
    .select({
      readAt: readings.readAt,
      value: readings.value,
      type: readings.type,
      oldMeterFinalValue: readings.oldMeterFinalValue,
      valueLow: readings.valueLow,
      oldMeterFinalValueLow: readings.oldMeterFinalValueLow,
    })
    .from(readings)
    .where(eq(readings.meterId, meterId))
    .orderBy(asc(readings.readAt));
}

/** The reading points of several meters, by meter id, oldest first. */
export async function readingPointsOfMeters(
  meterIds: number[],
): Promise<Map<number, ReadingPoint[]>> {
  const result = new Map<number, ReadingPoint[]>();
  if (meterIds.length === 0) return result;
  const rows = await db()
    .select({
      meterId: readings.meterId,
      readAt: readings.readAt,
      value: readings.value,
      type: readings.type,
      oldMeterFinalValue: readings.oldMeterFinalValue,
      valueLow: readings.valueLow,
      oldMeterFinalValueLow: readings.oldMeterFinalValueLow,
    })
    .from(readings)
    .where(inArray(readings.meterId, meterIds))
    .orderBy(asc(readings.readAt));
  for (const { meterId, ...point } of rows) {
    const list = result.get(meterId) ?? [];
    list.push(point);
    result.set(meterId, list);
  }
  return result;
}

export async function pricesOfMeter(meterId: number) {
  return db()
    .select()
    .from(meterPrices)
    .where(eq(meterPrices.meterId, meterId))
    .orderBy(desc(meterPrices.validFrom));
}

/** True when the user has at least one passkey. */
export async function userHasPasskey(userId: number) {
  const rows = await db()
    .select({ id: passkeys.id })
    .from(passkeys)
    .where(eq(passkeys.userId, userId))
    .limit(1);
  return rows.length > 0;
}

export async function invoicesOfMeter(meterId: number) {
  return db()
    .select()
    .from(invoices)
    .where(eq(invoices.meterId, meterId))
    .orderBy(desc(invoices.periodFrom));
}

export async function advancesOfMeter(meterId: number) {
  return db()
    .select()
    .from(advancePayments)
    .where(eq(advancePayments.meterId, meterId))
    .orderBy(desc(advancePayments.validFrom));
}

function byMeter<T extends { meterId: number }>(rows: T[]) {
  const result = new Map<number, T[]>();
  for (const row of rows) {
    const list = result.get(row.meterId) ?? [];
    list.push(row);
    result.set(row.meterId, list);
  }
  return result;
}

/** Prices and advance payments of several meters, by meter id. */
export async function costsOfMeters(meterIds: number[]) {
  if (meterIds.length === 0) {
    return { prices: new Map(), advances: new Map() } as const;
  }
  const [prices, advances] = await Promise.all([
    db()
      .select()
      .from(meterPrices)
      .where(inArray(meterPrices.meterId, meterIds)),
    db()
      .select()
      .from(advancePayments)
      .where(inArray(advancePayments.meterId, meterIds)),
  ]);
  return { prices: byMeter(prices), advances: byMeter(advances) };
}

export async function readingHasPhoto(readingId: number) {
  const rows = await db()
    .select({ id: readingPhotos.readingId })
    .from(readingPhotos)
    .where(eq(readingPhotos.readingId, readingId))
    .limit(1);
  return rows.length > 0;
}
