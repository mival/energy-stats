import { sendReminders } from "./reminders";

const HOUR_MS = 60 * 60 * 1000;
// Send emails only in the day, in the time zone of the server (TZ).
const FIRST_HOUR = 8;
const LAST_HOUR = 20;

async function tick() {
  const hour = new Date().getHours();
  if (hour < FIRST_HOUR || hour > LAST_HOUR) return;
  try {
    const sent = await sendReminders();
    if (sent > 0) console.info(`Reminder emails sent: ${sent}`);
  } catch (error) {
    console.error("Reminder check failed:", error);
  }
}

/** Checks the due readings each hour. The first check is one minute after the start. */
export function startReminderTimer() {
  setTimeout(tick, 60 * 1000).unref();
  setInterval(tick, HOUR_MS).unref();
}
