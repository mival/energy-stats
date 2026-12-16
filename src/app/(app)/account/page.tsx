import { eq } from "drizzle-orm";
import {
  Button,
  Card,
  Field,
  Input,
  Notice,
  PageTitle,
  Select,
} from "@/components/ui";
import { getT } from "@/i18n/server";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { mailEnabled } from "@/server/mail";
import { pushPublicKey } from "@/server/push";
import {
  changePassword,
  sendTestMail,
  setEmailReminders,
  setLocale,
} from "./actions";
import { PasskeysCard } from "./passkeys-card";
import { PushCard } from "./push-card";

export default async function AccountPage({
  searchParams,
}: PageProps<"/account">) {
  const user = await requireUser();
  const { t, locale } = await getT();
  const { saved, error, restored, readings, mailSent } = await searchParams;
  const mail = mailEnabled();
  const pushKey = pushPublicKey();
  const [settings] = mail
    ? await db()
        .select({ emailReminders: users.emailReminders })
        .from(users)
        .where(eq(users.id, user.id))
    : [];
  return (
    <>
      <PageTitle>{t("account.title")}</PageTitle>
      {saved ? <Notice>{t("common.saved")}</Notice> : null}
      {mailSent ? <Notice>{t("mail.testSent")}</Notice> : null}
      {restored ? (
        <Notice>
          {t("backup.restored", {
            places: String(restored),
            readings: String(readings ?? 0),
          })}
        </Notice>
      ) : null}
      <Notice kind="warning">
        {error === "password"
          ? t("account.wrongPassword")
          : error === "restore"
            ? t("backup.restoreError")
            : error === "mail"
              ? t("mail.error")
              : error
                ? t("validation.invalid")
                : null}
      </Notice>
      <p className="mb-4 text-sm text-muted">
        {user.name} · {user.email}
      </p>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <form action={setLocale} className="flex items-end gap-2">
            <Field label={t("account.language")} className="flex-1">
              <Select name="locale" defaultValue={locale}>
                <option value="cs">Čeština</option>
                <option value="en">English</option>
              </Select>
            </Field>
            <Button>{t("common.save")}</Button>
          </form>
        </Card>
        <Card>
          <form action={changePassword} className="flex flex-col gap-3">
            <Field label={t("account.currentPassword")}>
              <Input
                name="current"
                type="password"
                autoComplete="current-password"
                required
              />
            </Field>
            <Field label={t("account.newPassword")}>
              <Input
                name="password"
                type="password"
                minLength={10}
                autoComplete="new-password"
                required
              />
            </Field>
            <div>
              <Button>{t("account.changePassword")}</Button>
            </div>
          </form>
        </Card>
        <PasskeysCard user={user} t={t} locale={locale} />
        {mail ? (
          <Card>
            <h2 className="mb-1 font-medium">{t("mail.title")}</h2>
            <form action={setEmailReminders} className="flex flex-col gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="emailReminders"
                  defaultChecked={settings?.emailReminders ?? true}
                />
                {t("mail.reminders")}
              </label>
              <p className="text-sm text-muted">{t("mail.remindersHint")}</p>
              <div className="flex flex-wrap gap-2">
                <Button>{t("common.save")}</Button>
                <Button variant="secondary" formAction={sendTestMail}>
                  {t("mail.test")}
                </Button>
              </div>
            </form>
          </Card>
        ) : null}
        {pushKey ? (
          <PushCard
            publicKey={pushKey}
            labels={{
              title: t("push.title"),
              hint: t("push.hint"),
              on: t("push.on"),
              off: t("push.off"),
              enable: t("push.enable"),
              disable: t("push.disable"),
              test: t("push.test"),
              testSent: t("push.testSent"),
              unsupported: t("push.unsupported"),
              denied: t("push.denied"),
              failed: t("push.failed"),
            }}
          />
        ) : null}
        <Card>
          <h2 className="mb-1 font-medium">{t("backup.title")}</h2>
          <p className="mb-3 text-sm text-muted">{t("backup.hint")}</p>
          <form
            action="/api/backup"
            method="get"
            className="flex flex-wrap items-center gap-3"
          >
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="photos" />
              {t("backup.photos")}
            </label>
            <Button variant="secondary">{t("backup.download")}</Button>
          </form>
          <h3 className="mt-5 mb-1 font-medium">{t("backup.restoreTitle")}</h3>
          <p className="mb-3 text-sm text-muted">{t("backup.restoreHint")}</p>
          <form
            action="/api/restore"
            method="post"
            encType="multipart/form-data"
            className="flex flex-wrap items-center gap-3"
          >
            <fieldset className="grid w-full gap-1 text-sm">
              <legend className="sr-only">{t("backup.mode")}</legend>
              <label className="flex items-start gap-2">
                <input type="radio" name="mode" value="new" defaultChecked />
                <span>{t("backup.modeNew")}</span>
              </label>
              <label className="flex items-start gap-2">
                <input type="radio" name="mode" value="merge" />
                <span>{t("backup.modeMerge")}</span>
              </label>
            </fieldset>
            <Input
              type="file"
              name="file"
              accept="application/json,.json"
              required
              className="flex-1"
              aria-label={t("backup.file")}
            />
            <Button variant="secondary">{t("backup.restore")}</Button>
          </form>
        </Card>
      </div>
    </>
  );
}
