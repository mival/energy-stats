import "server-only";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import type { CurrentUser } from "../auth/session";
import { db } from "../db/client";
import { meters, placeMembers, places, readings } from "../db/schema";

/** Returns the place when the user is a member. Otherwise shows 404. */
export async function placeForUser(user: CurrentUser, placeId: number) {
  const rows = await db()
    .select({ place: places })
    .from(places)
    .innerJoin(placeMembers, eq(placeMembers.placeId, places.id))
    .where(and(eq(places.id, placeId), eq(placeMembers.userId, user.id)))
    .limit(1);
  if (!rows[0]) notFound();
  return rows[0].place;
}

/** Returns the meter when the user is a member of its place. Otherwise shows 404. */
export async function meterForUser(user: CurrentUser, meterId: number) {
  const rows = await db()
    .select({ meter: meters })
    .from(meters)
    .innerJoin(placeMembers, eq(placeMembers.placeId, meters.placeId))
    .where(and(eq(meters.id, meterId), eq(placeMembers.userId, user.id)))
    .limit(1);
  if (!rows[0]) notFound();
  return rows[0].meter;
}

/** Returns the reading when the user is a member of the place of its meter. Otherwise shows 404. */
export async function readingForUser(user: CurrentUser, readingId: number) {
  const rows = await db()
    .select({ reading: readings, meter: meters })
    .from(readings)
    .innerJoin(meters, eq(meters.id, readings.meterId))
    .innerJoin(placeMembers, eq(placeMembers.placeId, meters.placeId))
    .where(and(eq(readings.id, readingId), eq(placeMembers.userId, user.id)))
    .limit(1);
  if (!rows[0]) notFound();
  return rows[0];
}

export function parseId(value: unknown): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return id;
}
