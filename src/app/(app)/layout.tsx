import Link from "next/link";
import { logout } from "@/app/(public)/login/actions";
import { AccountMenu } from "@/components/account-menu";
import { ClearFlash } from "@/components/clear-flash";
import { OutboxSync } from "@/components/outbox-sync";
import { ServiceWorker } from "@/components/service-worker";
import { getT } from "@/i18n/server";
import { requireUser } from "@/server/auth/session";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const { t } = await getT();
  const links = [
    { href: "/places", label: t("nav.places") },
    ...(user.isAdmin ? [{ href: "/users", label: t("nav.users") }] : []),
    { href: "/account", label: t("nav.account") },
  ];
  return (
    <>
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-2">
          <Link href="/" className="text-lg font-semibold">
            {t("appName")}
          </Link>
          <nav aria-label={t("nav.main")}>
            <AccountMenu label={user.name} links={links}>
              <form action={logout}>
                <button
                  type="submit"
                  className="flex w-full cursor-pointer rounded-md px-3 py-2 text-left text-sm text-muted hover:bg-background hover:text-foreground"
                >
                  {t("nav.logout")}
                </button>
              </form>
            </AccountMenu>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 p-4">
        <ClearFlash />
        <ServiceWorker />
        <OutboxSync
          userId={user.id}
          waitingLabel={t("outbox.waiting")}
          failedLabel={t("outbox.failed")}
        />
        {children}
      </main>
    </>
  );
}
