import { eq } from "drizzle-orm";
import { ConfirmButton } from "@/components/confirm-button";
import { Button, Card, Input } from "@/components/ui";
import { formatDate, type Locale, type Translate } from "@/i18n";
import { relyingParty } from "@/server/auth/passkeys";
import type { CurrentUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { passkeys, users } from "@/server/db/schema";
import { AddPasskey, PasskeySync } from "./add-passkey";
import { deletePasskey, renamePasskey } from "./passkey-actions";

/** The passkeys of the user: list, rename, delete and add. */
export async function PasskeysCard({
  user,
  t,
  locale,
}: {
  user: CurrentUser;
  t: Translate;
  locale: Locale;
}) {
  const list = await db()
    .select({
      id: passkeys.id,
      name: passkeys.name,
      createdAt: passkeys.createdAt,
      lastUsedAt: passkeys.lastUsedAt,
    })
    .from(passkeys)
    .where(eq(passkeys.userId, user.id))
    .orderBy(passkeys.createdAt);
  const [row] = await db()
    .select({ passkeyUserId: users.passkeyUserId })
    .from(users)
    .where(eq(users.id, user.id));
  const { rpID } = await relyingParty();

  return (
    <Card>
      <h2 id="passkeys" className="mb-1 scroll-mt-4 font-medium">
        {t("passkey.title")}
      </h2>
      <p className="mb-3 text-sm text-muted">{t("passkey.hint")}</p>
      {list.length === 0 ? (
        <p className="mb-3 text-sm text-muted">{t("passkey.none")}</p>
      ) : (
        <ul className="mb-3 divide-y divide-border">
          {list.map((p) => (
            <li key={p.id} className="flex flex-wrap items-start gap-2 py-2">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{p.name}</div>
                <div className="text-xs text-muted">
                  {t("passkey.created", {
                    date: formatDate(locale, p.createdAt),
                  })}
                  {" · "}
                  {p.lastUsedAt
                    ? t("passkey.lastUsed", {
                        date: formatDate(locale, p.lastUsedAt),
                      })
                    : t("passkey.neverUsed")}
                </div>
                <details className="mt-1">
                  <summary className="cursor-pointer text-sm text-accent">
                    {t("passkey.rename")}
                  </summary>
                  <form action={renamePasskey} className="mt-2 flex gap-2">
                    <input type="hidden" name="id" value={p.id} />
                    <Input
                      name="name"
                      required
                      maxLength={100}
                      defaultValue={p.name}
                      aria-label={t("common.name")}
                      className="flex-1"
                    />
                    <Button variant="secondary">{t("common.save")}</Button>
                  </form>
                </details>
              </div>
              <form action={deletePasskey}>
                <input type="hidden" name="id" value={p.id} />
                <ConfirmButton
                  message={t("passkey.confirmDelete")}
                  confirmLabel={t("common.delete")}
                  cancelLabel={t("common.cancel")}
                  icon="bin"
                >
                  {t("passkey.delete", { name: p.name })}
                </ConfirmButton>
              </form>
            </li>
          ))}
        </ul>
      )}
      <AddPasskey
        labels={{
          add: t("passkey.add"),
          exists: t("passkey.exists"),
          failed: t("passkey.failed"),
          added: t("passkey.added"),
        }}
      />
      {row?.passkeyUserId ? (
        <PasskeySync
          rpId={rpID}
          userId={row.passkeyUserId}
          ids={list.map((p) => p.id)}
        />
      ) : null}
    </Card>
  );
}
