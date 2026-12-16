"use server";

import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { checkNewReading, type ReadingPoint } from "@/lib/consumption";
import { parseTypedNumber } from "@/lib/numbers";
import { problemMessage } from "@/lib/problem-messages";
import { requireUser } from "@/server/auth/session";
import { parseId, placeForUser } from "@/server/data/access";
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
    const value = parseTypedNumber(formData.get(`value_${meter.id}`));
    if (value === null) continue;
    const replacement = formData.get(`replacement_${meter.id}`) === "on";
    const oldFinal = replacement
      ? parseTypedNumber(formData.get(`oldFinal_${meter.id}`))
      : null;
    // A two-tariff meter needs the NT value too.
    const valueLow = meter.dualTariff
      ? parseTypedNumber(formData.get(`valueLow_${meter.id}`))
      : null;
    const oldFinalLow =
      meter.dualTariff && replacement
        ? parseTypedNumber(formData.get(`oldFinalLow_${meter.id}`))
        : null;
    if (
      Number.isNaN(value) ||
      value < 0 ||
      (oldFinal !== null && Number.isNaN(oldFinal)) ||
      (meter.dualTariff &&
        (valueLow === null ||
          Number.isNaN(valueLow) ||
          valueLow < 0 ||
          (replacement && (oldFinalLow === null || Number.isNaN(oldFinalLow)))))
    ) {
      warnings[meter.id] = t("validation.invalid");
      continue;
    }
    const point: ReadingPoint = {
      readAt,
      value,
      type: replacement ? "replacement" : "regular",
      oldMeterFinalValue: oldFinal,
      valueLow,
      oldMeterFinalValueLow: oldFinalLow,
    };
    const existing = await readingPointsOfMeter(meter.id);
    if (existing.some((p) => p.readAt.getTime() === readAt.getTime())) {
      warnings[meter.id] = t("reading.duplicate");
      continue;
    }
    const problem = checkNewReading(existing, point);
    if (problem && !force) {
      warnings[meter.id] = t(problemMessage[problem]);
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
          valueLow: row.point.valueLow ?? null,
          oldMeterFinalValueLow: row.point.oldMeterFinalValueLow ?? null,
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
