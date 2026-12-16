import Link from "next/link";
import { MonthlyChart } from "@/components/monthly-chart";
import {
  Button,
  ButtonLink,
  Card,
  Notice,
  PageTitle,
  TableScroll,
} from "@/components/ui";
import { formatDate, formatNumber, intlLocale } from "@/i18n";
import { getT } from "@/i18n/server";
import {
  highRegister,
  intervals,
  lowRegister,
  monthly,
  totalRegister,
} from "@/lib/consumption";
import { requireUser } from "@/server/auth/session";
import { meterForUser, parseId, placeForUser } from "@/server/data/access";
import {
  advancesOfMeter,
  invoicesOfMeter,
  pricesOfMeter,
  readingsOfMeter,
} from "@/server/data/queries";
import { importCsv } from "../actions";
import { BillCard } from "./bill-card";
import { HassCard } from "./hass-card";
import { InvoiceCheckCard } from "./invoice-check-card";
import { WeatherCard } from "./weather-card";

const VISIBLE_ROWS = 12;
const MONTHS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export default async function MeterPage({
  params,
  searchParams,
}: PageProps<"/meters/[id]">) {
  const user = await requireUser();
  const { t, locale } = await getT();
  const meter = await meterForUser(user, parseId((await params).id));
  const place = await placeForUser(user, meter.placeId);
  const { saved, error, imported, all } = await searchParams;
  const rows = await readingsOfMeter(meter.id);
  const list = intervals(totalRegister(rows));
  const months = monthly(totalRegister(rows));
  const years = [...new Set(months.map((m) => m.year))].sort((a, b) => b - a);
  const tag = intlLocale(locale);
  const monthName = (m: number) =>
    new Intl.DateTimeFormat(tag, { month: "long" }).format(
      new Date(2024, m, 15),
    );
  const fmt = (n: number, d = 3) => formatNumber(locale, n, d);
  const [prices, advances, invoiceList] = await Promise.all([
    pricesOfMeter(meter.id),
    advancesOfMeter(meter.id),
    invoicesOfMeter(meter.id),
  ]);
  const currency = new Intl.NumberFormat(tag, {
    style: "currency",
    currency: place.currency,
  });

  // Readings newest first. The interval before reading i is list[i - 1].
  const allRows = rows
    .map((r, i) => ({ ...r, interval: i > 0 ? list[i - 1] : undefined }))
    .reverse();
  const showAll = all === "1";
  const tableRows = showAll ? allRows : allRows.slice(0, VISIBLE_ROWS);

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
      <PageTitle
        actions={
          <ButtonLink href={`/places/${place.id}/read`}>
            {t("dashboard.enterReadings")}
          </ButtonLink>
        }
      >
        {meter.name}{" "}
        <span className="text-base font-normal text-muted">
          {t(`kind.${meter.kind}`)} · {meter.unit}
        </span>
      </PageTitle>
      {saved ? <Notice>{t("common.saved")}</Notice> : null}
      {imported !== undefined ? (
        <Notice>{t("meter.imported", { n: String(imported) })}</Notice>
      ) : null}
      {error ? <Notice kind="warning">{t("validation.invalid")}</Notice> : null}

      <div className="grid gap-6">
        {months.length > 0 ? (
          <Card>
            <h2 className="mb-1 font-medium">{t("meter.monthly")}</h2>
            <p className="mb-3 text-sm text-muted">{t("meter.monthlyNote")}</p>
            <MonthlyChart
              months={months}
              unit={meter.unit}
              locale={tag}
              incompleteLabel={t("meter.incomplete")}
            />
            <TableScroll label={t("meter.monthly")} className="mt-4">
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="text-left text-muted">
                    <th scope="col" className="py-1 pr-4 font-normal">
                      {t("meter.month")}
                    </th>
                    {years.map((y) => (
                      <th
                        key={y}
                        scope="col"
                        className="py-1 pr-4 text-right font-normal"
                      >
                        {y}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {MONTHS.map((m) => (
                    <tr key={m}>
                      <th
                        scope="row"
                        className="py-1 pr-4 text-left font-normal"
                      >
                        {monthName(m)}
                      </th>
                      {years.map((y) => {
                        const c = months.find(
                          (x) => x.year === y && x.month === m,
                        );
                        return (
                          <td
                            key={y}
                            className={`py-1 pr-4 text-right ${c && !c.complete ? "text-muted" : ""}`}
                            title={
                              c && !c.complete
                                ? t("meter.incomplete")
                                : undefined
                            }
                          >
                            {c ? fmt(c.consumption, 1) : "–"}
                            {c && !c.complete ? "*" : ""}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  <tr className="font-medium">
                    <th scope="row" className="py-1 pr-4 text-left">
                      {t("meter.yearTotal")}
                    </th>
                    {years.map((y) => (
                      <td key={y} className="py-1 pr-4 text-right">
                        {fmt(
                          months
                            .filter((x) => x.year === y)
                            .reduce((s, x) => s + x.consumption, 0),
                          1,
                        )}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </TableScroll>
          </Card>
        ) : null}

        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-medium">{t("meter.readings")}</h2>
            <a
              href={`/api/meters/${meter.id}/csv`}
              className="text-sm text-accent hover:underline"
            >
              {t("meter.export")}
            </a>
          </div>
          {rows.length === 0 ? (
            <p className="text-muted">{t("meter.noReadings")}</p>
          ) : null}
          {rows.length > 0 ? (
            <TableScroll label={t("meter.readings")}>
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="text-left text-muted">
                    <th scope="col" className="py-1 pr-3 font-normal">
                      {t("common.date")}
                    </th>
                    <th
                      scope="col"
                      className="py-1 pr-3 text-right font-normal"
                    >
                      {t("meter.value")}
                    </th>
                    <th
                      scope="col"
                      className="py-1 pr-3 text-right font-normal"
                    >
                      {t("meter.consumption")}
                    </th>
                    <th
                      scope="col"
                      className="py-1 pr-3 text-right font-normal"
                    >
                      {t("meter.days")}
                    </th>
                    <th
                      scope="col"
                      className="py-1 pr-3 text-right font-normal"
                    >
                      {t("meter.perDay")}
                    </th>
                    <th scope="col" className="py-1 pr-3 font-normal">
                      {t("meter.source")}
                    </th>
                    <th scope="col" className="py-1 pr-3 font-normal">
                      {t("common.note")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows.map((r) => (
                    <tr key={r.id} className="align-top">
                      <th
                        scope="row"
                        className="py-1 pr-3 text-left font-normal whitespace-nowrap"
                      >
                        <Link
                          href={`/readings/${r.id}`}
                          className="text-accent hover:underline"
                          title={t("reading.edit")}
                        >
                          {formatDate(locale, r.readAt)}
                        </Link>
                      </th>
                      <td className="py-1 pr-3 text-right whitespace-nowrap">
                        {r.valueLow !== null ? (
                          <>
                            <span className="text-muted">
                              {t("tariff.high")}
                            </span>{" "}
                            {fmt(r.value)}
                            <div>
                              <span className="text-muted">
                                {t("tariff.low")}
                              </span>{" "}
                              {fmt(r.valueLow)}
                            </div>
                          </>
                        ) : (
                          fmt(r.value)
                        )}
                        {r.type === "replacement" ? (
                          <div className="text-xs text-muted">
                            {t("reading.replacement")}:{" "}
                            {fmt(r.oldMeterFinalValue ?? 0)}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-1 pr-3 text-right">
                        {r.interval ? fmt(r.interval.consumption) : ""}
                      </td>
                      <td className="py-1 pr-3 text-right">
                        {r.interval ? fmt(r.interval.days, 0) : ""}
                      </td>
                      <td className="py-1 pr-3 text-right">
                        {r.interval ? fmt(r.interval.perDay, 2) : ""}
                      </td>
                      <td className="py-1 pr-3 whitespace-nowrap">
                        {t(`source.${r.source}`)}
                        {r.hasPhoto ? (
                          <>
                            {" · "}
                            <a
                              href={`/api/photos/${r.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-accent hover:underline"
                            >
                              {t("meter.photo")}
                            </a>
                          </>
                        ) : null}
                      </td>
                      <td className="py-1 pr-3">{r.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          ) : null}
          {!showAll && allRows.length > VISIBLE_ROWS ? (
            <Link
              href={`/meters/${meter.id}?all=1`}
              className="mt-3 inline-block text-sm text-accent hover:underline"
            >
              {t("meter.showAll", { n: allRows.length })}
            </Link>
          ) : null}
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-accent">
              {t("meter.import")}
            </summary>
            <form
              action={importCsv}
              className="mt-3 flex flex-wrap items-end gap-3"
            >
              <input type="hidden" name="meterId" value={meter.id} />
              <p className="w-full text-sm text-muted">
                {t("meter.importHelp")}
              </p>
              <input
                type="file"
                name="file"
                accept=".csv,text/csv"
                required
                className="text-sm"
              />
              <Button variant="secondary">{t("meter.import")}</Button>
            </form>
          </details>
        </Card>

        <HassCard
          t={t}
          meter={meter}
          months={months}
          monthName={(y, m) =>
            new Intl.DateTimeFormat(tag, {
              month: "long",
              year: "numeric",
            }).format(new Date(y, m, 15))
          }
          number={(n) => fmt(n, 1)}
          exact={(n) => fmt(n, 4)}
        />
        <WeatherCard
          t={t}
          meter={meter}
          place={place}
          months={months}
          number={(n, d) => fmt(n, d)}
        />
        <BillCard
          t={t}
          meter={meter}
          months={months}
          prices={prices}
          advances={advances}
          split={
            meter.dualTariff
              ? {
                  high: monthly(highRegister(rows)),
                  low: monthly(lowRegister(rows)),
                }
              : undefined
          }
          startMonthName={new Intl.DateTimeFormat(tag, {
            month: "long",
          }).format(new Date(2026, meter.billingStartMonth - 1, 1))}
          money={(n) => currency.format(n)}
          number={(n) => fmt(n, 0)}
        />
        <InvoiceCheckCard
          t={t}
          meter={meter}
          invoices={invoiceList}
          readings={rows}
          prices={prices}
          money={(n) => currency.format(n)}
          number={(n) => fmt(n, 0)}
          formatDay={(d) =>
            new Intl.DateTimeFormat(tag, {
              dateStyle: "medium",
              timeZone: "UTC",
            }).format(new Date(`${d}T00:00:00Z`))
          }
        />
      </div>
    </>
  );
}
