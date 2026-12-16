import { Card, TableScroll } from "@/components/ui";
import type { Translate } from "@/i18n";
import {
  highRegister,
  lowRegister,
  type ReadingPoint,
  totalRegister,
} from "@/lib/consumption";
import { periodCost } from "@/lib/costs";
import type { Invoice, Meter, MeterPrice } from "@/server/db/schema";

/** Each real invoice next to the consumption and the cost that the app calculates for the same period. */
export function InvoiceCheckCard({
  t,
  meter,
  invoices,
  readings,
  prices,
  money,
  number,
  formatDay,
}: {
  t: Translate;
  meter: Meter;
  invoices: Invoice[];
  readings: ReadingPoint[];
  prices: MeterPrice[];
  money: (n: number) => string;
  number: (n: number) => string;
  formatDay: (isoDay: string) => string;
}) {
  if (invoices.length === 0) return null;
  const rows = invoices.map((invoice) => ({
    invoice,
    app: meter.dualTariff
      ? periodCost(
          invoice.periodFrom,
          invoice.periodTo,
          highRegister(readings),
          prices,
          lowRegister(readings),
        )
      : periodCost(
          invoice.periodFrom,
          invoice.periodTo,
          totalRegister(readings),
          prices,
        ),
  }));
  const diff = (a: number, b: number) => {
    const d = a - b;
    const pct = b !== 0 ? (d / b) * 100 : 0;
    return `${d > 0 ? "+" : d < 0 ? "−" : ""}${money(Math.abs(d))} (${pct > 0 ? "+" : ""}${pct.toFixed(1)} %)`;
  };

  return (
    <Card>
      <h2 className="mb-1 font-medium">{t("invoice.checkTitle")}</h2>
      <p className="mb-2 text-sm text-muted">{t("invoice.checkNote")}</p>
      <TableScroll label={t("invoice.checkTitle")}>
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="text-left text-muted">
              <th scope="col" className="py-1 pr-4 font-normal">
                {t("invoice.period")}
              </th>
              <th scope="col" className="py-1 pr-4 text-right font-normal">
                {t("invoice.onInvoice")}
              </th>
              <th scope="col" className="py-1 pr-4 text-right font-normal">
                {t("invoice.inApp")}
              </th>
              <th scope="col" className="py-1 pr-4 text-right font-normal">
                {t("invoice.difference")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ invoice: i, app }) => (
              <tr key={i.id} className="align-top">
                <th scope="row" className="py-1 pr-4 text-left font-normal">
                  {formatDay(i.periodFrom)} – {formatDay(i.periodTo)}
                  {i.advancesPaid !== null ? (
                    <div className="text-xs text-muted">
                      {i.advancesPaid - i.total >= 0
                        ? t("costs.refund")
                        : t("costs.extra")}{" "}
                      {money(Math.abs(i.advancesPaid - i.total))}
                    </div>
                  ) : null}
                </th>
                <td className="py-1 pr-4 text-right whitespace-nowrap">
                  {money(i.total)}
                  {i.consumption !== null ? (
                    <div className="text-xs text-muted">
                      {number(i.consumption)} {meter.unit}
                    </div>
                  ) : null}
                </td>
                <td className="py-1 pr-4 text-right whitespace-nowrap">
                  {app === null ? (
                    <span className="text-muted">
                      {t("invoice.noReadings")}
                    </span>
                  ) : (
                    <>
                      {app.cost === null ? (
                        <span className="text-muted">{t("costs.noPrice")}</span>
                      ) : (
                        money(app.cost)
                      )}
                      {app.estimatedPrice ? (
                        <div className="text-xs text-muted">
                          {t("costs.priceEstimated")}
                        </div>
                      ) : null}
                      <div className="text-xs text-muted">
                        {number(app.consumption)} {meter.unit}
                      </div>
                    </>
                  )}
                </td>
                <td className="py-1 pr-4 text-right whitespace-nowrap">
                  {app?.cost != null ? diff(app.cost, i.total) : "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
    </Card>
  );
}
