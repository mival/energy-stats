"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseCsv } from "@/lib/csv";
import { requireUser } from "@/server/auth/session";
import { meterForUser, parseId } from "@/server/data/access";
import { db } from "@/server/db/client";
import { readings } from "@/server/db/schema";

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
