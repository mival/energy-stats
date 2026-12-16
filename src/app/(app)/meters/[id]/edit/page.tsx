import Link from "next/link";
import { MeterForm } from "@/components/meter-form";
import { ReauthDeleteButton } from "@/components/reauth-delete-button";
import { Card, Notice, PageTitle } from "@/components/ui";
import { formatNumber, intlLocale } from "@/i18n";
import { getT } from "@/i18n/server";
import { toLocalInput } from "@/lib/dates";
import { requireUser } from "@/server/auth/session";
import { meterForUser, parseId, placeForUser } from "@/server/data/access";
import {
  advancesOfMeter,
  invoicesOfMeter,
  pricesOfMeter,
  userHasPasskey,
} from "@/server/data/queries";
import { deleteMeter, updateMeter } from "../../../places/actions";
import { InvoicesCard } from "./invoices-card";
import { PricesCard } from "./prices-card";

/** Settings of one meter: data, prices, advance payments and delete. */
export default async function EditMeterPage({
  params,
  searchParams,
}: PageProps<"/meters/[id]/edit">) {
  const user = await requireUser();
  const { t, locale } = await getT();
  const meter = await meterForUser(user, parseId((await params).id));
  const place = await placeForUser(user, meter.placeId);
  const { saved, error } = await searchParams;
  const hasPasskey = await userHasPasskey(user.id);
  const [prices, advances, invoiceList] = await Promise.all([
    pricesOfMeter(meter.id),
    advancesOfMeter(meter.id),
    invoicesOfMeter(meter.id),
  ]);
  const tag = intlLocale(locale);
  const currency = new Intl.NumberFormat(tag, {
    style: "currency",
    currency: place.currency,
  });
  const unitCurrency = new Intl.NumberFormat(tag, {
    style: "currency",
    currency: place.currency,
    maximumFractionDigits: 4,
  });
  const dayFormat = new Intl.DateTimeFormat(tag, {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  return (
    <>
      <p className="mb-1 text-sm">
        <Link
          href={`/places/${place.id}`}
          className="text-accent hover:underline"
        >
          {place.name}
        </Link>
      </p>
      <PageTitle>
        {meter.name}{" "}
        <span className="text-base font-normal text-muted">
          {t("meter.settings")}
        </span>
      </PageTitle>
      {saved ? <Notice>{t("common.saved")}</Notice> : null}
      {error ? (
        <Notice kind="warning">
          {error === "reauth" ? t("reauth.wrong") : t("validation.invalid")}
        </Notice>
      ) : null}

      <div className="grid gap-6">
        <Card>
          <h2 className="mb-3 font-medium">{t("common.edit")}</h2>
          <MeterForm
            t={t}
            action={updateMeter}
            hidden={{ meterId: meter.id }}
            meter={meter}
            monthNames={Array.from({ length: 12 }, (_, i) =>
              new Intl.DateTimeFormat(tag, { month: "long" }).format(
                new Date(2026, i, 1),
              ),
            )}
          />
        </Card>

        <PricesCard
          t={t}
          meter={meter}
          prices={prices}
          advances={advances}
          money={(n) => currency.format(n)}
          unitMoney={(n) => unitCurrency.format(n)}
          formatDay={(d) => dayFormat.format(new Date(`${d}T00:00:00Z`))}
          today={toLocalInput(new Date()).slice(0, 10)}
        />

        <InvoicesCard
          t={t}
          meter={meter}
          invoices={invoiceList}
          money={(n) => currency.format(n)}
          number={(n) => formatNumber(locale, n, 3)}
          formatDay={(d) => dayFormat.format(new Date(`${d}T00:00:00Z`))}
        />

        <Card className="border-danger/40">
          <h2 className="mb-3 font-medium text-danger">{t("meter.danger")}</h2>
          <form action={deleteMeter}>
            <input type="hidden" name="meterId" value={meter.id} />
            <ReauthDeleteButton
              label={t("meter.deleteMeter")}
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
