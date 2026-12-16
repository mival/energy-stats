export async function register() {
  // Reminders run only in the Node.js server, and only when SMTP or the push keys are set.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const mail = process.env.SMTP_HOST && process.env.SMTP_FROM;
  const push = process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY;
  if (!mail && !push) return;
  const { startReminderTimer } = await import("./server/reminder-timer");
  startReminderTimer();
}
