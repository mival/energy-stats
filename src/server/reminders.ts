import "server-only";
import { desc, eq, inArray } from "drizzle-orm";
import { formatDate, isLocale, translator } from "@/i18n";
import { needsReminder } from "@/lib/consumption";
import { db } from "./db/client";
import {
  meters,
  placeMembers,
  places,
  pushSubscriptions,
  readings,
  users,
} from "./db/schema";
import { env } from "./env";
import { mailEnabled, sendMail } from "./mail";
import { pushEnabled, sendPush } from "./push";

/**
 * Sends one email and one push notification to each user with meters that are due.
 * Email: when SMTP is set and the user wants emails. Push: to each device that the user allowed.
 * It marks the meters, so the next reminder about them comes after a new reading or after a week.
 * Returns the number of emails and notifications.
 */
export async function sendReminders(now = new Date()): Promise<number> {
  const mail = mailEnabled();
  const push = pushEnabled();
  if (!mail && !push) return 0;
  const meterRows = await db()
    .select({
      id: meters.id,
      name: meters.name,
      reminderSentAt: meters.reminderSentAt,
      placeId: places.id,
      placeName: places.name,
      intervalDays: places.readingIntervalDays,
    })
    .from(meters)
    .innerJoin(places, eq(places.id, meters.placeId))
    .where(eq(meters.active, true));
  if (meterRows.length === 0) return 0;

  const lastRead = new Map<number, Date>();
  const readingRows = await db()
    .select({ meterId: readings.meterId, readAt: readings.readAt })
    .from(readings)
    .where(
      inArray(
        readings.meterId,
        meterRows.map((m) => m.id),
      ),
    )
    .orderBy(desc(readings.readAt));
  for (const r of readingRows) {
    if (!lastRead.has(r.meterId)) lastRead.set(r.meterId, r.readAt);
  }

  const due = meterRows.filter((m) =>
    needsReminder(
      lastRead.get(m.id) ?? null,
      m.intervalDays,
      m.reminderSentAt,
      now,
    ),
  );
  if (due.length === 0) return 0;

  const pushUsers = new Set(
    push
      ? (
          await db()
            .selectDistinct({ userId: pushSubscriptions.userId })
            .from(pushSubscriptions)
        ).map((r) => r.userId)
      : [],
  );
  const members = (
    await db()
      .select({
        placeId: placeMembers.placeId,
        userId: users.id,
        email: users.email,
        name: users.name,
        locale: users.locale,
        emailReminders: users.emailReminders,
      })
      .from(placeMembers)
      .innerJoin(users, eq(users.id, placeMembers.userId))
      .where(
        inArray(placeMembers.placeId, [...new Set(due.map((m) => m.placeId))]),
      )
  ).filter((m) => (mail && m.emailReminders) || pushUsers.has(m.userId));

  const byUser = new Map<
    number,
    {
      email: string;
      name: string;
      locale: string;
      wantsMail: boolean;
      meters: typeof due;
    }
  >();
  for (const member of members) {
    const entry = byUser.get(member.userId) ?? {
      email: member.email,
      name: member.name,
      locale: member.locale,
      wantsMail: mail && member.emailReminders,
      meters: [],
    };
    entry.meters.push(...due.filter((m) => m.placeId === member.placeId));
    byUser.set(member.userId, entry);
  }

  let sent = 0;
  const sentMeters = new Set<number>();
  for (const [userId, entry] of byUser) {
    const locale = isLocale(entry.locale) ? entry.locale : "cs";
    const t = translator(locale);
    const lines = entry.meters.map((m) => {
      const last = lastRead.get(m.id);
      return `- ${m.placeName}: ${m.name} (${
        last
          ? t("mail.lastReading", { date: formatDate(locale, last) })
          : t("mail.noReading")
      })`;
    });
    const placeIds = [...new Set(entry.meters.map((m) => m.placeId))];
    const link = env().APP_PUBLIC_URL
      ? `\n\n${env().APP_PUBLIC_URL}${placeIds.length === 1 ? `/places/${placeIds[0]}/read` : "/"}`
      : "";
    if (entry.wantsMail) {
      try {
        await sendMail({
          to: entry.email,
          subject: t("mail.reminderSubject"),
          text: `${t("mail.hello", { name: entry.name })}\n\n${t("mail.reminderBody")}\n\n${lines.join("\n")}${link}\n\n${t("mail.footer")}`,
        });
        sent++;
        for (const m of entry.meters) sentMeters.add(m.id);
      } catch (error) {
        console.error("Reminder email failed:", error);
      }
    }
    if (pushUsers.has(userId)) {
      const devices = await sendPush([userId], {
        title: t("mail.reminderSubject"),
        body: entry.meters.map((m) => `${m.placeName}: ${m.name}`).join(", "),
        url: placeIds.length === 1 ? `/places/${placeIds[0]}/read` : "/",
      });
      sent += devices;
      if (devices > 0) for (const m of entry.meters) sentMeters.add(m.id);
    }
  }
  // Mark also the meters of places without a member who wants reminders. Else the app checks them each hour.
  const withRecipients = new Set(members.map((x) => x.placeId));
  for (const m of due) {
    if (!withRecipients.has(m.placeId)) sentMeters.add(m.id);
  }
  if (sentMeters.size > 0) {
    await db()
      .update(meters)
      .set({ reminderSentAt: now })
      .where(inArray(meters.id, [...sentMeters]));
  }
  return sent;
}
