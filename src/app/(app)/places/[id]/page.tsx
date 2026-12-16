import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { IconLink } from "@/components/icons";
import { MeterForm } from "@/components/meter-form";
import { ReauthDeleteButton } from "@/components/reauth-delete-button";
import {
  Button,
  ButtonLink,
  Card,
  Field,
  Input,
  Notice,
  PageTitle,
} from "@/components/ui";
import { getT } from "@/i18n/server";
import { requireUser } from "@/server/auth/session";
import { parseId, placeForUser } from "@/server/data/access";
import {
  membersOfPlace,
  metersOfPlaces,
  userHasPasskey,
} from "@/server/data/queries";
import { weatherEnabled } from "@/server/weather";
import {
  addMember,
  createMeter,
  deletePlace,
  removeMember,
  updatePlace,
} from "../actions";

export default async function PlacePage({
  params,
  searchParams,
}: PageProps<"/places/[id]">) {
  const user = await requireUser();
  const { t } = await getT();
  const place = await placeForUser(user, parseId((await params).id));
  const { error, saved } = await searchParams;
  const hasPasskey = await userHasPasskey(user.id);
  const [members, meters] = await Promise.all([
    membersOfPlace(place.id),
    metersOfPlaces([place.id]),
  ]);
  return (
    <>
      <PageTitle
        actions={
          <ButtonLink href={`/places/${place.id}/read`}>
            {t("dashboard.enterReadings")}
          </ButtonLink>
        }
      >
        {place.name}
      </PageTitle>
      {saved ? <Notice>{t("common.saved")}</Notice> : null}
      {error === "member" ? (
        <Notice kind="warning">{t("places.memberNotFound")}</Notice>
      ) : null}
      {error === "lastMember" ? (
        <Notice kind="warning">{t("places.lastMember")}</Notice>
      ) : null}
      {error === "reauth" ? (
        <Notice kind="warning">{t("reauth.wrong")}</Notice>
      ) : null}
      {error === "invalid" ? (
        <Notice kind="warning">{t("validation.invalid")}</Notice>
      ) : null}

      <div className="grid gap-6">
        <Card>
          <h2 className="mb-3 font-medium">{t("places.meters")}</h2>
          {meters.length === 0 ? (
            <p className="text-muted">{t("common.none")}</p>
          ) : null}
          <ul className="mb-4 divide-y divide-border">
            {meters.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-2 py-2">
                <Link
                  href={`/meters/${m.id}`}
                  className="font-medium hover:text-accent"
                >
                  {m.name}
                </Link>
                <span className="text-sm text-muted">
                  {t(`kind.${m.kind}`)} · {m.unit}
                  {m.active ? "" : ` · ${t("meter.active")}: ${t("common.no")}`}
                </span>
                <IconLink
                  href={`/meters/${m.id}/edit`}
                  icon="pencil"
                  label={t("meter.editMeter", { name: m.name })}
                  className="ml-auto"
                />
              </li>
            ))}
          </ul>
          <details>
            <summary className="cursor-pointer text-sm text-accent">
              {t("places.newMeter")}
            </summary>
            <div className="mt-3">
              <MeterForm
                t={t}
                action={createMeter}
                hidden={{ placeId: place.id }}
              />
            </div>
          </details>
        </Card>

        <Card>
          <h2 className="mb-3 font-medium">{t("places.members")}</h2>
          <ul className="mb-4 divide-y divide-border">
            {members.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between gap-2 py-2"
              >
                <span>
                  {m.name} <span className="text-sm text-muted">{m.email}</span>
                </span>
                <form action={removeMember}>
                  <input type="hidden" name="placeId" value={place.id} />
                  <input type="hidden" name="userId" value={m.id} />
                  <ConfirmButton
                    message={t("common.confirmDelete")}
                    confirmLabel={t("common.delete")}
                    cancelLabel={t("common.cancel")}
                  >
                    {t("places.removeMember")}
                  </ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
          <form action={addMember} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="placeId" value={place.id} />
            <Field label={t("places.addMember")} className="flex-1">
              <Input name="email" type="email" required />
            </Field>
            <Button variant="secondary">{t("common.add")}</Button>
          </form>
        </Card>

        <Card>
          <h2 className="mb-3 font-medium">{t("common.edit")}</h2>
          <form action={updatePlace} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="placeId" value={place.id} />
            <Field label={t("common.name")}>
              <Input name="name" required defaultValue={place.name} />
            </Field>
            <Field label={t("places.address")}>
              <Input name="address" defaultValue={place.address ?? ""} />
            </Field>
            <Field label={t("places.currency")} hint={t("places.currencyHint")}>
              <Input
                name="currency"
                required
                pattern="[A-Za-z]{3}"
                maxLength={3}
                autoCapitalize="characters"
                defaultValue={place.currency}
                className="uppercase"
              />
            </Field>
            <Field label={t("places.interval")} hint={t("places.intervalHint")}>
              <Input
                name="readingIntervalDays"
                type="number"
                min={0}
                max={366}
                required
                defaultValue={place.readingIntervalDays}
              />
            </Field>
            {weatherEnabled() ? (
              <fieldset className="grid gap-3 sm:grid-cols-2">
                <legend className="mb-1 text-sm text-muted">
                  {t("weather.location")}
                </legend>
                <Field label={t("weather.latitude")}>
                  <Input
                    name="latitude"
                    type="number"
                    step="any"
                    min={-90}
                    max={90}
                    placeholder="50.08"
                    defaultValue={place.latitude ?? ""}
                  />
                </Field>
                <Field label={t("weather.longitude")}>
                  <Input
                    name="longitude"
                    type="number"
                    step="any"
                    min={-180}
                    max={180}
                    placeholder="14.42"
                    defaultValue={place.longitude ?? ""}
                  />
                </Field>
                <p className="text-xs text-muted sm:col-span-2">
                  {t("weather.locationHint")}
                </p>
              </fieldset>
            ) : null}
            <div>
              <Button>{t("common.save")}</Button>
            </div>
          </form>
        </Card>
        <Card className="border-danger/40">
          <h2 className="mb-3 font-medium text-danger">{t("places.danger")}</h2>
          <form action={deletePlace}>
            <input type="hidden" name="placeId" value={place.id} />
            <ReauthDeleteButton
              label={t("places.deletePlace")}
              message={t("common.confirmDelete")}
              hint={t("reauth.hint")}
              passwordLabel={t("reauth.password")}
              passkeyLabel={t("reauth.passkey")}
              passkeyFailed={t("reauth.failed")}
              cancelLabel={t("common.cancel")}
              hasPasskey={hasPasskey}
            />
          </form>
        </Card>
      </div>
    </>
  );
}
