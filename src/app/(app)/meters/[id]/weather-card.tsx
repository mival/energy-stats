import { Card, TableScroll } from "@/components/ui";
import type { Translate } from "@/i18n";
import type { MonthConsumption } from "@/lib/consumption";
import { periodLabel } from "@/lib/costs";
import { fitHeating, monthlyDegreeDays, normalizeYears } from "@/lib/weather";
import type { Meter, Place } from "@/server/db/schema";
import { weatherEnabled, weatherOf } from "@/server/weather";

// Weather years for the long-term average, before the current year.
const AVERAGE_YEARS = 10;

/** Gas consumption of each year, also for an average winter. Only for gas meters with a place location. */
export async function WeatherCard({
  t,
  meter,
  place,
  months,
  number,
}: {
  t: Translate;
  meter: Meter;
  place: Place;
  months: MonthConsumption[];
  number: (n: number, decimals?: number) => string;
}) {
  if (!weatherEnabled() || meter.kind !== "gas") return null;
  if (place.latitude === null || place.longitude === null) {
    return (
      <Card>
        <h2 className="mb-1 font-medium">{t("weather.title")}</h2>
        <p className="text-sm text-muted">{t("weather.noLocation")}</p>
      </Card>
    );
  }
  const firstYear = Math.min(
    months[0]?.year ?? new Date().getFullYear(),
    new Date().getFullYear() - AVERAGE_YEARS,
  );
  const days = await weatherOf(
    place.latitude,
    place.longitude,
    `${firstYear}-01-01`,
  );
  const weather = monthlyDegreeDays(days);
  const model = fitHeating(months, weather);
  const result = model
    ? normalizeYears(months, weather, model, meter.billingStartMonth - 1)
    : null;

  return (
    <Card>
      <h2 className="mb-1 font-medium">{t("weather.title")}</h2>
      {!model || !result || result.years.length === 0 ? (
        <p className="text-sm text-muted">
          {days.length === 0 ? t("weather.noData") : t("weather.tooFew")}
        </p>
      ) : (
        <>
          <p className="mb-2 text-sm text-muted">
            {t("weather.note", {
              base: number(model.basePerDay, 2),
              heating: number(model.perDegreeDay, 3),
              unit: meter.unit,
              average: number(result.averageDegreeDays, 0),
            })}
          </p>
          <TableScroll label={t("weather.title")}>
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
                    {t("weather.degreeDays")}
                  </th>
                  <th scope="col" className="py-1 pr-4 text-right font-normal">
                    {t("weather.normalized")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.years.map((y) => (
                  <tr key={y.year}>
                    <th scope="row" className="py-1 pr-4 text-left font-normal">
                      {periodLabel(y.year, meter.billingStartMonth - 1)}
                    </th>
                    <td className="py-1 pr-4 text-right whitespace-nowrap">
                      {number(y.consumption, 0)} {meter.unit}
                    </td>
                    <td className="py-1 pr-4 text-right whitespace-nowrap">
                      {number(y.degreeDays, 0)}
                    </td>
                    <td className="py-1 pr-4 text-right whitespace-nowrap font-medium">
                      {number(y.normalized, 0)} {meter.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
          <p className="mt-2 text-xs text-muted">{t("weather.source")}</p>
        </>
      )}
    </Card>
  );
}
