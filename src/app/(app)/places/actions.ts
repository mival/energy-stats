"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { confirmIdentity } from "@/server/auth/reauth";
import { requireUser } from "@/server/auth/session";
import { meterForUser, parseId, placeForUser } from "@/server/data/access";
import { db } from "@/server/db/client";
import {
  meterKind,
  meters,
  placeMembers,
  places,
  users,
} from "@/server/db/schema";

const optionalText = z
  .string()
  .trim()
  .max(500)
  .transform((v) => v || null);

const placeSchema = z.object({
  name: z.string().trim().min(1).max(200),
  address: optionalText,
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/)
    .optional(),
  readingIntervalDays: z.coerce.number().int().min(0).max(366).optional(),
  // Empty text = no location.
  latitude: z
    .union([
      z.literal("").transform(() => null),
      z.coerce.number().min(-90).max(90),
    ])
    .optional(),
  longitude: z
    .union([
      z.literal("").transform(() => null),
      z.coerce.number().min(-180).max(180),
    ])
    .optional(),
});

function fields(formData: FormData, names: string[]) {
  return Object.fromEntries(
    names.map((n) => [n, String(formData.get(n) ?? "")]),
  );
}

export async function createPlace(formData: FormData) {
  const user = await requireUser();
  const data = placeSchema.safeParse(fields(formData, ["name", "address"]));
  if (!data.success) redirect("/places?error=invalid");
  const id = await db().transaction(async (tx) => {
    const [place] = await tx
      .insert(places)
      .values(data.data)
      .returning({ id: places.id });
    await tx
      .insert(placeMembers)
      .values({ placeId: place.id, userId: user.id });
    return place.id;
  });
  redirect(`/places/${id}`);
}

export async function updatePlace(formData: FormData) {
  const user = await requireUser();
  const place = await placeForUser(user, parseId(formData.get("placeId")));
  const names = ["name", "address", "currency", "readingIntervalDays"];
  // The form has the location fields only when the weather is on.
  if (formData.has("latitude")) names.push("latitude", "longitude");
  const data = placeSchema.safeParse(fields(formData, names));
  if (!data.success) redirect(`/places/${place.id}?error=invalid`);
  await db().update(places).set(data.data).where(eq(places.id, place.id));
  revalidatePath("/", "layout");
  redirect(`/places/${place.id}?saved=1`);
}

export async function deletePlace(formData: FormData) {
  const user = await requireUser();
  const place = await placeForUser(user, parseId(formData.get("placeId")));
  if (!(await confirmIdentity(user, formData.get("password")))) {
    redirect(`/places/${place.id}?error=reauth`);
  }
  await db().delete(places).where(eq(places.id, place.id));
  revalidatePath("/", "layout");
  redirect("/places");
}

export async function addMember(formData: FormData) {
  const user = await requireUser();
  const place = await placeForUser(user, parseId(formData.get("placeId")));
  const email = String(formData.get("email") ?? "").trim();
  const [member] = await db()
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = lower(${email})`)
    .limit(1);
  if (!member) redirect(`/places/${place.id}?error=member`);
  await db()
    .insert(placeMembers)
    .values({ placeId: place.id, userId: member.id })
    .onConflictDoNothing();
  redirect(`/places/${place.id}?saved=1`);
}

export async function removeMember(formData: FormData) {
  const user = await requireUser();
  const place = await placeForUser(user, parseId(formData.get("placeId")));
  const userId = parseId(formData.get("userId"));
  const [{ count }] = await db()
    .select({ count: sql<number>`count(*)::int` })
    .from(placeMembers)
    .where(eq(placeMembers.placeId, place.id));
  // Without a member, nobody can open the place again.
  if (count <= 1) redirect(`/places/${place.id}?error=lastMember`);
  await db()
    .delete(placeMembers)
    .where(
      and(eq(placeMembers.placeId, place.id), eq(placeMembers.userId, userId)),
    );
  redirect(userId === user.id ? "/places" : `/places/${place.id}?saved=1`);
}

const meterSchema = z.object({
  name: z.string().trim().min(1).max(200),
  kind: z.enum(meterKind.enumValues),
  unit: z.string().trim().min(1).max(20),
  serialNumber: optionalText,
  decimals: z.coerce.number().int().min(0).max(4),
  hassEntityId: optionalText,
  hassFactor: z.coerce.number().positive().max(1_000_000),
  position: z.coerce.number().int().min(0).max(1000),
  active: z.boolean(),
  dualTariff: z.boolean(),
  billingStartMonth: z.coerce.number().int().min(1).max(12).optional(),
});

function meterFields(formData: FormData) {
  return {
    ...fields(formData, [
      "name",
      "kind",
      "unit",
      "serialNumber",
      "decimals",
      "hassEntityId",
    ]),
    position: String(formData.get("position") || "0"),
    hassFactor: String(formData.get("hassFactor") || "1")
      .replace(/\s/g, "")
      .replace(",", "."),
    active: formData.get("active") === "on",
    dualTariff: formData.get("dualTariff") === "on",
    billingStartMonth: formData.get("billingStartMonth") ?? undefined,
  };
}

export async function createMeter(formData: FormData) {
  const user = await requireUser();
  const place = await placeForUser(user, parseId(formData.get("placeId")));
  const data = meterSchema.safeParse({
    ...meterFields(formData),
    active: true,
  });
  if (!data.success) redirect(`/places/${place.id}?error=invalid`);
  await db()
    .insert(meters)
    .values({ ...data.data, placeId: place.id });
  revalidatePath("/", "layout");
  redirect(`/places/${place.id}?saved=1`);
}

export async function updateMeter(formData: FormData) {
  const user = await requireUser();
  const meter = await meterForUser(user, parseId(formData.get("meterId")));
  const data = meterSchema.safeParse(meterFields(formData));
  if (!data.success) redirect(`/meters/${meter.id}/edit?error=invalid`);
  await db().update(meters).set(data.data).where(eq(meters.id, meter.id));
  revalidatePath("/", "layout");
  redirect(`/places/${meter.placeId}?saved=1`);
}

export async function deleteMeter(formData: FormData) {
  const user = await requireUser();
  const meter = await meterForUser(user, parseId(formData.get("meterId")));
  if (!(await confirmIdentity(user, formData.get("password")))) {
    redirect(`/meters/${meter.id}/edit?error=reauth`);
  }
  await db().delete(meters).where(eq(meters.id, meter.id));
  revalidatePath("/", "layout");
  redirect(`/places/${meter.placeId}`);
}
