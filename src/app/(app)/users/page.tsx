import { asc } from "drizzle-orm";
import { ConfirmButton } from "@/components/confirm-button";
import { Button, Card, Field, Input, Notice, PageTitle } from "@/components/ui";
import { getT } from "@/i18n/server";
import { requireAdmin } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { createUser, deleteUser, resetPassword } from "./actions";

export default async function UsersPage({ searchParams }: PageProps<"/users">) {
  const admin = await requireAdmin();
  const { t } = await getT();
  const { saved, error } = await searchParams;
  const list = await db()
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      isAdmin: users.isAdmin,
    })
    .from(users)
    .orderBy(asc(users.name));
  const errorText =
    error === "exists"
      ? t("users.exists")
      : error === "self"
        ? t("users.cannotDeleteSelf")
        : error
          ? t("validation.invalid")
          : null;
  return (
    <>
      <PageTitle>{t("users.title")}</PageTitle>
      {saved ? <Notice>{t("common.saved")}</Notice> : null}
      <Notice kind="warning">{errorText}</Notice>
      <Card className="mb-6">
        <ul className="divide-y divide-border">
          {list.map((u) => (
            <li
              key={u.id}
              className="flex flex-wrap items-end justify-between gap-3 py-3"
            >
              <div>
                <div className="font-medium">
                  {u.name}{" "}
                  {u.isAdmin ? (
                    <span className="text-sm text-muted">
                      ({t("users.admin")})
                    </span>
                  ) : null}
                </div>
                <div className="text-sm text-muted">{u.email}</div>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <form action={resetPassword} className="flex items-end gap-2">
                  <input type="hidden" name="userId" value={u.id} />
                  <Field label={t("users.resetPassword")}>
                    <Input
                      name="password"
                      type="password"
                      minLength={10}
                      autoComplete="new-password"
                      required
                    />
                  </Field>
                  <Button variant="secondary">{t("common.save")}</Button>
                </form>
                {u.id !== admin.id ? (
                  <form action={deleteUser}>
                    <input type="hidden" name="userId" value={u.id} />
                    <ConfirmButton
                      message={t("common.confirmDelete")}
                      confirmLabel={t("common.delete")}
                      cancelLabel={t("common.cancel")}
                    >
                      {t("common.delete")}
                    </ConfirmButton>
                  </form>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <h2 className="mb-3 font-medium">{t("users.new")}</h2>
        <form action={createUser} className="grid gap-3 sm:grid-cols-2">
          <Field label={t("login.email")}>
            <Input name="email" type="email" required autoComplete="off" />
          </Field>
          <Field label={t("common.personName")}>
            <Input name="name" required />
          </Field>
          <Field label={t("users.password")}>
            <Input
              name="password"
              type="password"
              minLength={10}
              required
              autoComplete="new-password"
            />
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" name="isAdmin" />
            {t("users.admin")}
          </label>
          <div>
            <Button>{t("common.add")}</Button>
          </div>
        </form>
      </Card>
    </>
  );
}
