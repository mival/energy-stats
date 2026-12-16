import Link from "next/link";
import { IconLink } from "@/components/icons";
import { Sparkline } from "@/components/sparkline";
import { ButtonLink, Card, PageTitle } from "@/components/ui";
import { formatDate, formatNumber, intlLocale } from "@/i18n";
import { getT } from "@/i18n/server";
import {
  daysUntilReading,
  highRegister,
  intervals,
  lastCompleteMonths,
  lowRegister,
  monthly,
  totalRegister,
  yearOverYear,
} from "@/lib/consumption";
import { periodLabel, periodStartYear, yearBill } from "@/lib/costs";
import { requireUser } from "@/server/auth/session";
import {
  costsOfMeters,
  latestReadings,
  metersOfPlaces,
  placesOfUser,
  readingPointsOfMeters,
} from "@/server/data/queries";

const DAY_MS = 24 * 60 * 60 * 1000;

export default async function DashboardPage() {
  const user = await requireUser();
  const { t, locale } = await getT();
  const places = await placesOfUser(user);
  const meters = (await metersOfPlaces(places.map((p) => p.id))).filter(
    (m) => m.active,
  );
  const latest = await latestReadings(meters.map((m) => m.id));
  const meterIds = meters.map((m) => m.id);
  const [points, costs] = await Promise.all([
    readingPointsOfMeters(meterIds),
    costsOfMeters(meterIds),
  ]);
  const tag = intlLocale(locale);
  const monthFormat = new Intl.DateTimeFormat(tag, {
    month: "short",
    year: "numeric",
  });
  const monthLabel = (m: { year: number; month: number }) =>
    monthFormat.format(new Date(m.year, m.month, 1));
  const percent = new Intl.NumberFormat(tag, {
    style: "percent",
    maximumFractionDigits: 0,
    signDisplay: "exceptZero",
  });

  return (
    <>
      <PageTitle>{t("dashboard.title")}</PageTitle>
      {places.length === 0 ? (
        <Card>
          <p className="mb-3 text-muted">{t("dashboard.empty")}</p>
          <ButtonLink href="/places">{t("dashboard.createPlace")}</ButtonLink>
        </Card>
      ) : null}
      <div className="flex flex-col gap-6">
        {places.map((place) => (
          <Card key={place.id}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <h2 className="text-lg font-medium">{place.name}</h2>
                <IconLink
                  href={`/places/${place.id}`}
                  icon="gear"
                  label={t("places.settingsOf", { name: place.name })}
                />
              </div>
              <ButtonLink href={`/places/${place.id}/read`}>
                {t("dashboard.enterReadings")}
              </ButtonLink>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {meters
                .filter((m) => m.placeId === place.id)
                .map((meter) => {
                  const pair = latest.get(meter.id) ?? [];
                  const last = pair[0];
                  const interval =
                    pair.length === 2
                      ? intervals(totalRegister(pair))[0]
                      : undefined;
                  const meterPoints = points.get(meter.id) ?? [];
                  const months = monthly(totalRegister(meterPoints));
                  const trend = lastCompleteMonths(months);
                  const yoy = yearOverYear(months);
                  const startMonth = meter.billingStartMonth - 1;
                  const billYear = periodStartYear(new Date(), startMonth);
                  const bill = yearBill(
                    billYear,
                    meter.dualTariff
                      ? monthly(highRegister(meterPoints))
                      : months,
                    costs.prices.get(meter.id) ?? [],
                    costs.advances.get(meter.id) ?? [],
                    meter.dualTariff
                      ? monthly(lowRegister(meterPoints))
                      : undefined,
                    startMonth,
                  );
                  const money = new Intl.NumberFormat(tag, {
                    style: "currency",
                    currency: place.currency,
                    maximumFractionDigits: 0,
                  });
                  const due = daysUntilReading(
                    last?.readAt ?? null,
                    place.readingIntervalDays,
                    new Date(),
                  );
                  const daysAgo = last
                    ? Math.floor((Date.now() - last.readAt.getTime()) / DAY_MS)
                    : null;
                  return (
                    <li
                      key={meter.id}
                      className="relative rounded-md border border-border p-3 has-[.tile-link:hover]:border-accent"
                    >
                      {/* The meter name is the link. Its ::after covers the tile, so all of the tile opens the meter. */}
                      <div className="text-sm text-muted">
                        {t(`kind.${meter.kind}`)}
                      </div>
                      {due !== null && due <= 0 ? (
                        <p className="mt-1 mb-1 inline-flex rounded bg-warning-bg px-2 py-0.5 text-xs font-medium text-warning-fg">
                          {t("dashboard.due")}
                        </p>
                      ) : null}
                      <Link
                        href={`/meters/${meter.id}`}
                        className="tile-link block font-medium after:absolute after:inset-0 after:rounded-md after:content-['']"
                      >
                        {meter.name}
                      </Link>
                      <IconLink
                        href={`/meters/${meter.id}/edit`}
                        icon="gear"
                        label={t("meter.settingsOf", { name: meter.name })}
                        className="absolute top-1 right-1 z-10"
                      />
                      {last ? (
                        <dl className="mt-2 grid grid-cols-2 gap-1 text-sm">
                          <dt className="text-muted">
                            {t("dashboard.lastReading")}
                          </dt>
                          <dd className="text-right tabular-nums">
                            {last.valueLow !== null &&
                            last.valueLow !== undefined
                              ? `${t("tariff.high")} ${formatNumber(locale, last.value)} · ${t("tariff.low")} ${formatNumber(locale, last.valueLow)}`
                              : formatNumber(locale, last.value)}{" "}
                            {meter.unit}
                            <br />
                            <span className="text-muted">
                              {formatDate(locale, last.readAt)} ·{" "}
                              {daysAgo === 0
                                ? t("dashboard.today")
                                : t("dashboard.daysAgo", { n: daysAgo ?? 0 })}
                            </span>
                          </dd>
                          {interval ? (
                            <>
                              <dt className="text-muted">
                                {t("dashboard.perDay")}
                              </dt>
                              <dd className="text-right tabular-nums">
                                {formatNumber(locale, interval.perDay, 2)}{" "}
                                {meter.unit}
                              </dd>
                            </>
                          ) : null}
                          {due !== null && due > 0 ? (
                            <>
                              <dt className="text-muted">
                                {t("dashboard.next")}
                              </dt>
                              <dd className="text-right tabular-nums">
                                {formatDate(
                                  locale,
                                  new Date(
                                    last.readAt.getTime() +
                                      place.readingIntervalDays * DAY_MS,
                                  ),
                                )}
                              </dd>
                            </>
                          ) : null}
                          {yoy ? (
                            <>
                              <dt className="text-muted">{monthLabel(yoy)}</dt>
                              <dd className="text-right tabular-nums">
                                {t("dashboard.vsLastYear", {
                                  change: percent.format(yoy.change),
                                })}
                              </dd>
                            </>
                          ) : null}
                          {bill ? (
                            <>
                              <dt className="text-muted">
                                {t("dashboard.forecast", {
                                  year: periodLabel(billYear, startMonth),
                                })}
                              </dt>
                              <dd className="text-right tabular-nums">
                                {formatNumber(locale, bill.consumption, 0)}{" "}
                                {meter.unit}
                                {bill.cost !== null ? (
                                  <>
                                    <br />
                                    {money.format(bill.cost)}
                                  </>
                                ) : null}
                                {bill.balance !== null && bill.advances > 0 ? (
                                  <span
                                    className={`block ${bill.balance < 0 ? "text-danger" : "text-ok-fg"}`}
                                  >
                                    {bill.balance < 0
                                      ? t("costs.extra")
                                      : t("costs.refund")}{" "}
                                    {money.format(Math.abs(bill.balance))}
                                  </span>
                                ) : null}
                                {bill.cost !== null &&
                                (bill.estimatedPrice ||
                                  (bill.advances > 0 &&
                                    bill.advanceMonths < 12)) ? (
                                  <span className="block text-xs text-muted">
                                    {bill.advances > 0 &&
                                    bill.advanceMonths < 12
                                      ? t("costs.advanceMonths", {
                                          n: bill.advanceMonths,
                                        })
                                      : t("costs.priceEstimated")}
                                  </span>
                                ) : null}
                              </dd>
                            </>
                          ) : null}
                        </dl>
                      ) : (
                        <p className="mt-2 text-sm text-muted">
                          {t("meter.noReadings")}
                        </p>
                      )}
                      <Sparkline
                        months={trend}
                        label={t("dashboard.trend")}
                        formatMonth={monthLabel}
                        formatValue={(v) =>
                          `${formatNumber(locale, v, 1)} ${meter.unit}`
                        }
                      />
                    </li>
                  );
                })}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
