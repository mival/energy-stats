import { ButtonLink } from "@/components/ui";
import { getT } from "@/i18n/server";

export default async function NotFound() {
  const { t } = await getT();
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-3 p-4 text-center">
      <p className="text-5xl font-semibold text-muted">404</p>
      <h1 className="text-xl font-semibold">{t("notFound.title")}</h1>
      <p className="text-muted">{t("notFound.text")}</p>
      <ButtonLink href="/">{t("notFound.back")}</ButtonLink>
    </main>
  );
}
