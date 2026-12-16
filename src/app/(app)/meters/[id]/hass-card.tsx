import { Card, TableScroll } from "@/components/ui";
import type { Translate } from "@/i18n";
import type { MonthConsumption } from "@/lib/consumption";
import { compareWithHass } from "@/lib/hass";
import type { Meter } from "@/server/db/schema";
import { hassEnabled, hassMonths } from "@/server/hass";

// Months of Home Assistant statistics to show.
const MONTHS_BACK = 24;

/** The consumption from the readings next to the Home Assistant statistics of the same months. */
export async function HassCard({
  t,
  meter,
  months,
  monthName,
  number,
  exact,
}: {
  t: Translate;
  meter: Meter;
  months: MonthConsumption[];
  monthName: (year: number, month: number) => string;
  /** Number with 1 decimal place. */
  number: (n: number) => string;
  /** Number with up to 4 decimal places, for the factor. */
  exact: (n: number) => string;
}) {
  if (!hassEnabled() || !meter.hassEntityId) return null;
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - MONTHS_BACK + 1, 1);
  const hass = await hassMonths(meter.hassEntityId, from);
  const rows = hass
    ? compareWithHass(months, hass.months, meter.hassFactor)
    : [];

  return (
    <Card>
      <h2 className="mb-1 font-medium">{t("hass.title")}</h2>
      <p className="mb-2 text-sm text-muted">
        {t("hass.note", { entity: meter.hassEntityId })}
        {meter.hassFactor !== 1
          ? ` ${t("hass.factorNote", { factor: exact(meter.hassFactor), unit: meter.unit })}`
          : ""}
      </p>
      {hass === null ? (
        <p className="text-sm text-muted">{t("hass.failed")}</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted">{t("hass.noData")}</p>
      ) : (
        <TableScroll label={t("hass.title")}>
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-left text-muted">
                <th scope="col" className="py-1 pr-4 font-normal">
                  {t("meter.month")}
                </th>
                <th scope="col" className="py-1 pr-4 text-right font-normal">
                  {t("hass.readings")}
                </th>
                <th scope="col" className="py-1 pr-4 text-right font-normal">
                  {t("hass.hass")}
                </th>
                <th scope="col" className="py-1 pr-4 text-right font-normal">
                  {t("invoice.difference")}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.year}-${r.month}`}>
                  <th scope="row" className="py-1 pr-4 text-left font-normal">
                    {monthName(r.year, r.month)}
                  </th>
                  <td
                    className={`py-1 pr-4 text-right whitespace-nowrap ${r.complete ? "" : "text-muted"}`}
                  >
                    {r.meter === null
                      ? "–"
                      : `${number(r.meter)} ${meter.unit}${r.complete ? "" : "*"}`}
                  </td>
                  <td className="py-1 pr-4 text-right whitespace-nowrap">
                    {number(r.hass)} {meter.unit}
                  </td>
                  <td className="py-1 pr-4 text-right whitespace-nowrap">
                    {r.differencePercent === null
                      ? "–"
                      : `${r.differencePercent > 0 ? "+" : r.differencePercent < 0 ? "−" : ""}${number(Math.abs(r.differencePercent))} %`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
      {hass && hass.dropped > 0 ? (
        <p className="mt-2 text-xs text-muted">
          {t("hass.spikes", {
            count: hass.dropped,
            total: number(hass.droppedTotal / meter.hassFactor),
            unit: meter.unit,
          })}
        </p>
      ) : null}
      <p className="mt-2 text-xs text-muted">{t("hass.footnote")}</p>
    </Card>
  );
}
