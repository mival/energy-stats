"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseCsv } from "@/lib/csv";
import { parseTypedNumber } from "@/lib/numbers";
import { requireUser } from "@/server/auth/session";
import { meterForUser, parseId } from "@/server/data/access";
import { db } from "@/server/db/client";
import {
  advancePayments,
  invoices,
  meterPrices,
  readings,
} from "@/server/db/schema";

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A non-negative number from the form, or null when it is empty or wrong. */
function amount(formData: FormData, name: string) {
  const n = parseTypedNumber(formData.get(name));
  return n === null || Number.isNaN(n) || n < 0 ? null : n;
}

function day(formData: FormData) {
  const value = String(formData.get("validFrom") ?? "");
  return ISO_DAY.test(value) ? value : null;
}

export async function addPrice(formData: FormData) {
  const user = await requireUser();
  const meter = await meterForUser(user, parseId(formData.get("meterId")));
  const validFrom = day(formData);
  const unitPrice = amount(formData, "unitPrice");
  // Empty NT price = the same price as VT.
  const unitPriceLow = formData.get("unitPriceLow")
    ? amount(formData, "unitPriceLow")
    : null;
  const fixed = formData.get("fixedPerMonth")
    ? amount(formData, "fixedPerMonth")
    : 0;
  const estimated = formData.get("estimated") === "on";
  if (!validFrom || unitPrice === null || fixed === null) {
    redirect(`/meters/${meter.id}/edit?error=invalid#costs`);
  }
  await db()
    .insert(meterPrices)
    .values({
      meterId: meter.id,
      validFrom,
      unitPrice,
      unitPriceLow,
      fixedPerMonth: fixed,
      estimated,
    })
    .onConflictDoUpdate({
      target: [meterPrices.meterId, meterPrices.validFrom],
      set: { unitPrice, unitPriceLow, fixedPerMonth: fixed, estimated },
    });
  revalidatePath("/", "layout");
  redirect(`/meters/${meter.id}/edit?saved=1#costs`);
}

export async function deletePrice(formData: FormData) {
  const user = await requireUser();
  const meter = await meterForUser(user, parseId(formData.get("meterId")));
  await db()
    .delete(meterPrices)
    .where(
      and(
        eq(meterPrices.id, parseId(formData.get("id"))),
        eq(meterPrices.meterId, meter.id),
      ),
    );
  revalidatePath("/", "layout");
  redirect(`/meters/${meter.id}/edit?saved=1#costs`);
}

export async function addAdvance(formData: FormData) {
  const user = await requireUser();
  const meter = await meterForUser(user, parseId(formData.get("meterId")));
  const validFrom = day(formData);
  const perMonth = amount(formData, "perMonth");
  const estimated = formData.get("estimated") === "on";
  if (!validFrom || perMonth === null) {
    redirect(`/meters/${meter.id}/edit?error=invalid#costs`);
  }
  await db()
    .insert(advancePayments)
    .values({ meterId: meter.id, validFrom, perMonth, estimated })
    .onConflictDoUpdate({
      target: [advancePayments.meterId, advancePayments.validFrom],
      set: { perMonth, estimated },
    });
  revalidatePath("/", "layout");
  redirect(`/meters/${meter.id}/edit?saved=1#costs`);
}

export async function deleteAdvance(formData: FormData) {
  const user = await requireUser();
  const meter = await meterForUser(user, parseId(formData.get("meterId")));
  await db()
    .delete(advancePayments)
    .where(
      and(
        eq(advancePayments.id, parseId(formData.get("id"))),
        eq(advancePayments.meterId, meter.id),
      ),
    );
  revalidatePath("/", "layout");
  redirect(`/meters/${meter.id}/edit?saved=1#costs`);
}

export async function addInvoice(formData: FormData) {
  const user = await requireUser();
  const meter = await meterForUser(user, parseId(formData.get("meterId")));
  const periodFrom = String(formData.get("periodFrom") ?? "");
  const periodTo = String(formData.get("periodTo") ?? "");
  const total = amount(formData, "total");
  const consumption = formData.get("consumption")
    ? amount(formData, "consumption")
    : null;
  const advancesPaid = formData.get("advancesPaid")
    ? amount(formData, "advancesPaid")
    : null;
  const note = String(formData.get("note") ?? "")
    .trim()
    .slice(0, 500);
  if (
    !ISO_DAY.test(periodFrom) ||
    !ISO_DAY.test(periodTo) ||
    periodTo < periodFrom ||
    total === null ||
    (formData.get("consumption") && consumption === null) ||
    (formData.get("advancesPaid") && advancesPaid === null)
  ) {
    redirect(`/meters/${meter.id}/edit?error=invalid#invoices`);
  }
  await db()
    .insert(invoices)
    .values({
      meterId: meter.id,
      periodFrom,
      periodTo,
      total,
      consumption,
      advancesPaid,
      note: note || null,
    });
  revalidatePath("/", "layout");
  redirect(`/meters/${meter.id}/edit?saved=1#invoices`);
}

export async function deleteInvoice(formData: FormData) {
  const user = await requireUser();
  const meter = await meterForUser(user, parseId(formData.get("meterId")));
  await db()
    .delete(invoices)
    .where(
      and(
        eq(invoices.id, parseId(formData.get("id"))),
        eq(invoices.meterId, meter.id),
      ),
    );
  revalidatePath("/", "layout");
  redirect(`/meters/${meter.id}/edit?saved=1#invoices`);
}

export async function importCsv(formData: FormData) {
  const user = await requireUser();
  const meter = await meterForUser(user, parseId(formData.get("meterId")));
  const file = formData.get("file");
  if (
    !(file instanceof File) ||
    file.size === 0 ||
    file.size > 2 * 1024 * 1024
  ) {
    redirect(`/meters/${meter.id}?error=invalid`);
  }
  const rows = parseCsv(await file.text());
  if (rows === null) redirect(`/meters/${meter.id}?error=invalid`);
  let count = 0;
  if (rows.length > 0) {
    const inserted = await db()
      .insert(readings)
      .values(
        rows.map((r) => ({
          meterId: meter.id,
          readAt: r.readAt,
          value: r.value,
          type: r.type,
          oldMeterFinalValue: r.oldMeterFinalValue,
          valueLow: r.valueLow,
          oldMeterFinalValueLow: r.oldMeterFinalValueLow,
          note: r.note,
          source: "import" as const,
          createdById: user.id,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: readings.id });
    count = inserted.length;
  }
  revalidatePath("/", "layout");
  redirect(`/meters/${meter.id}?imported=${count}`);
}
