import { redirect } from "next/navigation";
import { ServiceWorker } from "@/components/service-worker";
import { Button, Card, Field, Input, Notice } from "@/components/ui";
import { getT } from "@/i18n/server";
import { getCurrentUser } from "@/server/auth/session";
import { login, setGuestLocale } from "./actions";
import { PasskeyLogin } from "./passkey-login";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/");
  const { t, locale } = await getT();
  const { error } = await searchParams;
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-4 p-4">
      <ServiceWorker clearPages />
      <h1 className="text-center text-3xl font-semibold">{t("appName")}</h1>
      <Card>
        <h2 className="mb-4 text-lg font-medium">{t("login.title")}</h2>
        {error ? (
          <Notice kind="warning">
            {t(error === "limit" ? "login.tooMany" : "login.error")}
          </Notice>
        ) : null}
        <form action={login} className="flex flex-col gap-3">
          <Field label={t("login.email")}>
            <Input
              name="email"
              type="email"
              autoComplete="username webauthn"
              required
            />
          </Field>
          <Field label={t("login.password")}>
            <Input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </Field>
          <Button>{t("login.submit")}</Button>
        </form>
        <div className="mt-3">
          <PasskeyLogin
            labels={{
              button: t("passkey.login"),
              failed: t("passkey.loginFailed"),
              unknown: t("passkey.unknown"),
              limit: t("login.tooMany"),
            }}
          />
        </div>
      </Card>
      <form action={setGuestLocale} className="text-center text-sm">
        <input
          type="hidden"
          name="locale"
          value={locale === "cs" ? "en" : "cs"}
        />
        <button type="submit" className="text-accent underline cursor-pointer">
          {locale === "cs" ? "English" : "Čeština"}
        </button>
      </form>
    </main>
  );
}
