import Link from "next/link";
import { Button, Card, Field, Input, Notice, PageTitle } from "@/components/ui";
import { getT } from "@/i18n/server";
import { requireUser } from "@/server/auth/session";
import { placesOfUser } from "@/server/data/queries";
import { createPlace } from "./actions";

export default async function PlacesPage({
  searchParams,
}: PageProps<"/places">) {
  const user = await requireUser();
  const { t } = await getT();
  const { error } = await searchParams;
  const places = await placesOfUser(user);
  return (
    <>
      <PageTitle>{t("places.title")}</PageTitle>
      {error ? <Notice kind="warning">{t("validation.invalid")}</Notice> : null}
      <Card className="mb-6">
        {places.length === 0 ? (
          <p className="text-muted">{t("common.none")}</p>
        ) : null}
        <ul className="divide-y divide-border">
          {places.map((p) => (
            <li key={p.id} className="py-2">
              <Link
                href={`/places/${p.id}`}
                className="font-medium hover:text-accent"
              >
                {p.name}
              </Link>
              {p.address ? (
                <span className="ml-2 text-sm text-muted">{p.address}</span>
              ) : null}
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <h2 className="mb-3 font-medium">{t("places.new")}</h2>
        <form action={createPlace} className="grid gap-3 sm:grid-cols-2">
          <Field label={t("common.name")}>
            <Input name="name" required />
          </Field>
          <Field label={t("places.address")}>
            <Input name="address" />
          </Field>
          <div>
            <Button>{t("common.add")}</Button>
          </div>
        </form>
      </Card>
    </>
  );
}
