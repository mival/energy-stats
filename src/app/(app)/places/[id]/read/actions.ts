"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { checkNewValue, type ReadingPoint } from "@/lib/consumption";
import { requireUser } from "@/server/auth/session";
import { meterForUser, parseId, placeForUser } from "@/server/data/access";
import { metersOfPlaces, readingPointsOfMeter } from "@/server/data/queries";
import { db } from "@/server/db/client";
import { readingPhotos, readingSource, readings } from "@/server/db/schema";

export type SaveState = {
  status: "idle" | "saved" | "error";
  message?: string;
  /** Warnings for each meter id. The user can save anyway. */
  warnings?: Record<number, string>;
};

const MAX_PHOTO_BYTES = 6 * 1024 * 1024;
// Only raster formats. An SVG file can contain a script.
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

function parseNumber(value: FormDataEntryValue | null): number | null {
  const text = String(value ?? "")
    .trim()
    .replace(/\s/g, "")
    .replace(",", ".");
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : Number.NaN;
}

export async function saveReadings(
  _prev: SaveState,
  formData: FormData,
): Promise<SaveState> {
  const user = await requireUser();
  const { t } = await getT();
  const place = await placeForUser(user, parseId(formData.get("placeId")));
  const meters = (await metersOfPlaces([place.id])).filter((m) => m.active);
  const readAt = new Date(String(formData.get("readAt") ?? ""));
  if (Number.isNaN(readAt.getTime()))
    return { status: "error", message: t("validation.invalid") };
  const force = formData.get("force") === "on";

  type Row = {
    meterId: number;
    point: ReadingPoint;
    source: (typeof readingSource.enumValues)[number];
    note: string | null;
    photo: File | null;
  };
  const rows: Row[] = [];
  const warnings: Record<number, string> = {};

  for (const meter of meters) {
    const value = parseNumber(formData.get(`value_${meter.id}`));
    if (value === null) continue;
    const replacement = formData.get(`replacement_${meter.id}`) === "on";
    const oldFinal = replacement
      ? parseNumber(formData.get(`oldFinal_${meter.id}`))
      : null;
    if (
      Number.isNaN(value) ||
      value < 0 ||
      (oldFinal !== null && Number.isNaN(oldFinal))
    ) {
      warnings[meter.id] = t("validation.invalid");
      continue;
    }
    const point: ReadingPoint = {
      readAt,
      value,
      type: replacement ? "replacement" : "regular",
      oldMeterFinalValue: oldFinal,
    };
    const existing = await readingPointsOfMeter(meter.id);
    if (existing.some((p) => p.readAt.getTime() === readAt.getTime())) {
      warnings[meter.id] = t("reading.duplicate");
      continue;
    }
    const problem = checkNewValue(existing, point);
    if (problem && !force) {
      warnings[meter.id] = t(
        problem === "lower_than_previous" ? "reading.lower" : "reading.higher",
      );
    }
    const sourceRaw = String(formData.get(`source_${meter.id}`) ?? "manual");
    const source = (readingSource.enumValues as readonly string[]).includes(
      sourceRaw,
    )
      ? (sourceRaw as Row["source"])
      : "manual";
    const photoEntry = formData.get(`photo_${meter.id}`);
    const photo =
      photoEntry instanceof File &&
      photoEntry.size > 0 &&
      photoEntry.size <= MAX_PHOTO_BYTES &&
      PHOTO_TYPES.includes(photoEntry.type)
        ? photoEntry
        : null;
    const note = String(formData.get(`note_${meter.id}`) ?? "").trim() || null;
    rows.push({ meterId: meter.id, point, source, note, photo });
  }

  if (Object.keys(warnings).length > 0) {
    return { status: "error", message: t("validation.invalid"), warnings };
  }
  if (rows.length === 0)
    return { status: "error", message: t("reading.nothing") };

  const photos = await Promise.all(
    rows.map(async (r) =>
      r.photo ? Buffer.from(await r.photo.arrayBuffer()) : null,
    ),
  );
  await db().transaction(async (tx) => {
    for (const [i, row] of rows.entries()) {
      const [created] = await tx
        .insert(readings)
        .values({
          meterId: row.meterId,
          readAt: row.point.readAt,
          value: row.point.value,
          type: row.point.type,
          oldMeterFinalValue: row.point.oldMeterFinalValue,
          source: row.source,
          note: row.note,
          createdById: user.id,
        })
        .returning({ id: readings.id });
      const data = photos[i];
      if (data && row.photo) {
        await tx
          .insert(readingPhotos)
          .values({ readingId: created.id, contentType: row.photo.type, data });
      }
    }
  });
  revalidatePath("/", "layout");
  return { status: "saved", message: t("reading.saved", { n: rows.length }) };
}

export async function deleteReading(formData: FormData) {
  const user = await requireUser();
  const readingId = parseId(formData.get("readingId"));
  const [row] = await db()
    .select({ meterId: readings.meterId })
    .from(readings)
    .where(eq(readings.id, readingId))
    .limit(1);
  if (!row) return;
  await meterForUser(user, row.meterId);
  await db().delete(readings).where(eq(readings.id, readingId));
  revalidatePath("/", "layout");
}
