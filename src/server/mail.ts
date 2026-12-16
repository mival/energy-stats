import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "./env";

let transport: Transporter | undefined;

/** True when SMTP is set. Without it the app sends no email. */
export function mailEnabled(): boolean {
  const e = env();
  return Boolean(e.SMTP_HOST && e.SMTP_FROM);
}

export async function sendMail(message: {
  to: string;
  subject: string;
  text: string;
}) {
  const e = env();
  if (!e.SMTP_HOST || !e.SMTP_FROM) throw new Error("SMTP is not set.");
  transport ??= nodemailer.createTransport({
    host: e.SMTP_HOST,
    port: e.SMTP_PORT,
    secure: e.SMTP_SECURE,
    auth: e.SMTP_USER
      ? { user: e.SMTP_USER, pass: e.SMTP_PASSWORD ?? "" }
      : undefined,
  });
  await transport.sendMail({ from: e.SMTP_FROM, ...message });
}
