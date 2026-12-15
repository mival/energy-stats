import Link from "next/link";
import { logout } from "@/app/(public)/login/actions";
import { ClearFlash } from "@/components/clear-flash";
import { NavLinks } from "@/components/nav-links";
import { getT } from "@/i18n/server";
import { requireUser } from "@/server/auth/session";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const { t } = await getT();
  const links = [
    { href: "/", label: t("nav.dashboard") },
    { href: "/places", label: t("nav.places") },
    ...(user.isAdmin ? [{ href: "/users", label: t("nav.users") }] : []),
    { href: "/account", label: t("nav.account") },
  ];
  return (
    <>
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
          <Link href="/" className="mr-2 text-lg font-semibold">
            {t("appName")}
          </Link>
          <nav
            aria-label={t("nav.main")}
            className="order-last w-full sm:order-none sm:w-auto"
          >
            <NavLinks links={links} />
          </nav>
          <form action={logout} className="ml-auto">
            <button
              type="submit"
              className="text-sm text-muted hover:text-foreground cursor-pointer"
            >
              {t("nav.logout")}
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 p-4">
        <ClearFlash />
        {children}
      </main>
    </>
  );
}
