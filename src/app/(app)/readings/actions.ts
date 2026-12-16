"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { checkNewReading, type ReadingPoint } from "@/lib/consumption";
import { parseTypedNumber } from "@/lib/numbers";
import { problemMessage } from "@/lib/problem-messages";
import { requireUser } from "@/server/auth/session";
import { parseId, readingForUser } from "@/server/data/access";
import { db } from "@/server/db/client";
import { readings } from "@/server/db/schema";

export type EditState = { message?: string };

export async function updateReading(
  _prev: EditState,
  formData: FormData,
): Promise<EditState> {
  const user = await requireUser();
  const { t } = await getT();
  const { reading, meter } = await readingForUser(
    user,
    parseId(formData.get("readingId")),
  );
  const readAt = new Date(String(formData.get("readAt") ?? ""));
  const value = parseTypedNumber(formData.get("value"));
  const replacement = formData.get("replacement") === "on";
  const oldFinal = replacement
    ? parseTypedNumber(formData.get("oldFinal"))
    : null;
  // A two-tariff meter has an NT value too.
  const valueLow = meter.dualTariff
    ? parseTypedNumber(formData.get("valueLow"))
    : null;
  const oldFinalLow =
    meter.dualTariff && replacement
      ? parseTypedNumber(formData.get("oldFinalLow"))
      : null;
  if (
    Number.isNaN(readAt.getTime()) ||
    value === null ||
    Number.isNaN(value) ||
    value < 0 ||
    (replacement && (oldFinal === null || Number.isNaN(oldFinal))) ||
    (meter.dualTariff &&
      (valueLow === null ||
        Number.isNaN(valueLow) ||
        valueLow < 0 ||
        (replacement && (oldFinalLow === null || Number.isNaN(oldFinalLow)))))
  ) {
    return { message: t("validation.invalid") };
  }
  const others: ReadingPoint[] = await db()
    .select({
      readAt: readings.readAt,
      value: readings.value,
      type: readings.type,
      oldMeterFinalValue: readings.oldMeterFinalValue,
      valueLow: readings.valueLow,
      oldMeterFinalValueLow: readings.oldMeterFinalValueLow,
    })
    .from(readings)
    .where(and(eq(readings.meterId, meter.id), ne(readings.id, reading.id)));
  if (others.some((p) => p.readAt.getTime() === readAt.getTime())) {
    return { message: t("reading.duplicate") };
  }
  const point: ReadingPoint = {
    readAt,
    value,
    type: replacement ? "replacement" : "regular",
    oldMeterFinalValue: oldFinal,
    valueLow,
    oldMeterFinalValueLow: oldFinalLow,
  };
  const problem = checkNewReading(others, point);
  if (problem && formData.get("force") !== "on") {
    return { message: t(problemMessage[problem]) };
  }
  const note = String(formData.get("note") ?? "").trim() || null;
  await db()
    .update(readings)
    .set({
      readAt,
      value,
      type: point.type,
      oldMeterFinalValue: oldFinal,
      valueLow,
      oldMeterFinalValueLow: oldFinalLow,
      note,
    })
    .where(eq(readings.id, reading.id));
  revalidatePath("/", "layout");
  redirect(`/meters/${meter.id}?saved=1`);
}

export async function deleteReading(formData: FormData) {
  const user = await requireUser();
  const { reading, meter } = await readingForUser(
    user,
    parseId(formData.get("readingId")),
  );
  await db().delete(readings).where(eq(readings.id, reading.id));
  revalidatePath("/", "layout");
  redirect(`/meters/${meter.id}?saved=1`);
}
