import { Card, TableScroll } from "@/components/ui";
import type { Translate } from "@/i18n";
import type { MonthConsumption } from "@/lib/consumption";
import { periodLabel, periodStartYear, yearBill } from "@/lib/costs";
import type { AdvancePayment, Meter, MeterPrice } from "@/server/db/schema";

/** The yearly bill of one meter: cost, advance payments and the difference. Read only. */
export function BillCard({
  t,
  meter,
  months,
  split,
  prices,
  advances,
  money,
  number,
  startMonthName,
}: {
  t: Translate;
  meter: Meter;
  months: MonthConsumption[];
  /** VT and NT months of a two-tariff meter. The bill prices them apart. */
  split?: { high: MonthConsumption[]; low: MonthConsumption[] };
  prices: MeterPrice[];
  advances: AdvancePayment[];
  money: (n: number) => string;
  number: (n: number) => string;
  /** Name of the first month of the billing year, for the note. */
  startMonthName: string;
}) {
  const startMonth = meter.billingStartMonth - 1;
  const current = periodStartYear(new Date(), startMonth);
  const years = [0, 1, 2, 3].map((i) => current - i);
  if (prices.length === 0 && advances.length === 0) return null;
  const bills = years
    .map((y) =>
      yearBill(
        y,
        split?.high ?? months,
        prices,
        advances,
        split?.low,
        startMonth,
      ),
    )
    // A past year without one complete month is only a guess. Do not show it.
    .filter((b) => b !== null)
    .filter((b) => b.actualMonths > 0 || b.year === current);

  return (
    <Card>
      <h2 id="costs" className="mb-1 scroll-mt-4 font-medium">
        {t("costs.bill")}
      </h2>
      <p className="mb-2 text-sm text-muted">
        {startMonth === 0
          ? t("costs.billNote")
          : t("costs.billNotePeriod", { month: startMonthName })}
      </p>
      {bills.length > 0 ? (
        <TableScroll label={t("costs.bill")}>
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-left text-muted">
                <th scope="col" className="py-1 pr-4 font-normal">
                  {t("costs.year")}
                </th>
                <th scope="col" className="py-1 pr-4 text-right font-normal">
                  {t("costs.consumption")}
                </th>
                <th scope="col" className="py-1 pr-4 text-right font-normal">
                  {t("costs.cost")}
                </th>
                <th scope="col" className="py-1 pr-4 text-right font-normal">
                  {t("costs.advances")}
                </th>
                <th scope="col" className="py-1 pr-4 text-right font-normal">
                  {t("costs.balance")}
                </th>
              </tr>
            </thead>
            <tbody>
              {bills.map((b) => (
                <tr key={b.year}>
                  <th scope="row" className="py-1 pr-4 text-left font-normal">
                    {periodLabel(b.year, b.startMonth)}
                    {b.actualMonths < 12 ? (
                      <div className="text-xs text-muted">
                        {t("costs.estimate", { n: b.actualMonths })}
                      </div>
                    ) : null}
                  </th>
                  <td className="py-1 pr-4 text-right whitespace-nowrap">
                    {number(b.consumption)} {meter.unit}
                  </td>
                  <td className="py-1 pr-4 text-right whitespace-nowrap">
                    {b.cost === null ? (
                      <span className="text-muted">{t("costs.noPrice")}</span>
                    ) : (
                      <>
                        {money(b.cost)}
                        {b.estimatedPrice ? (
                          <div className="text-xs text-muted">
                            {t("costs.priceEstimated")}
                          </div>
                        ) : null}
                      </>
                    )}
                  </td>
                  <td className="py-1 pr-4 text-right whitespace-nowrap">
                    {money(b.advances)}
                    {advances.length > 0 && b.advanceMonths < 12 ? (
                      <div className="text-xs text-muted">
                        {t("costs.advanceMonths", { n: b.advanceMonths })}
                      </div>
                    ) : b.estimatedAdvance ? (
                      <div className="text-xs text-muted">
                        {t("costs.estimatedShort")}
                      </div>
                    ) : null}
                  </td>
                  <td className="py-1 pr-4 text-right whitespace-nowrap">
                    {b.balance === null ||
                    (advances.length > 0 && b.advanceMonths === 0) ? (
                      "–"
                    ) : (
                      <>
                        {money(Math.abs(b.balance))}
                        <div
                          className={`text-xs ${b.balance < 0 ? "text-danger" : "text-ok-fg"}`}
                        >
                          {b.balance < 0 ? t("costs.extra") : t("costs.refund")}
                        </div>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      ) : null}
    </Card>
  );
}
