export async function register() {
  // Email reminders run only in the Node.js server and only when SMTP is set.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (!process.env.SMTP_HOST || !process.env.SMTP_FROM) return;
  const { startReminderTimer } = await import("./server/reminder-timer");
  startReminderTimer();
}
