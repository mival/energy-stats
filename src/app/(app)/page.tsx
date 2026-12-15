import Link from "next/link";
import { ButtonLink, Card, PageTitle } from "@/components/ui";
import { formatDate, formatNumber } from "@/i18n";
import { getT } from "@/i18n/server";
import { intervals } from "@/lib/consumption";
import { requireUser } from "@/server/auth/session";
import {
  latestReadings,
  metersOfPlaces,
  placesOfUser,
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

  return (
    <>
      <PageTitle>{t("dashboard.title")}</PageTitle>
      {places.length === 0 ? (
        <p className="text-muted">{t("dashboard.empty")}</p>
      ) : null}
      <div className="flex flex-col gap-6">
        {places.map((place) => (
          <Card key={place.id}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-medium">
                <Link
                  href={`/places/${place.id}`}
                  className="hover:text-accent"
                >
                  {place.name}
                </Link>
              </h2>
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
                    pair.length === 2 ? intervals(pair)[0] : undefined;
                  const daysAgo = last
                    ? Math.floor((Date.now() - last.readAt.getTime()) / DAY_MS)
                    : null;
                  return (
                    <li key={meter.id}>
                      <Link
                        href={`/meters/${meter.id}`}
                        className="block rounded-md border border-border p-3 hover:border-accent"
                      >
                        <div className="text-sm text-muted">
                          {t(`kind.${meter.kind}`)}
                        </div>
                        <div className="font-medium">{meter.name}</div>
                        {last ? (
                          <dl className="mt-2 grid grid-cols-2 gap-1 text-sm">
                            <dt className="text-muted">
                              {t("dashboard.lastReading")}
                            </dt>
                            <dd className="text-right tabular-nums">
                              {formatNumber(locale, last.value)} {meter.unit}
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
                          </dl>
                        ) : (
                          <p className="mt-2 text-sm text-muted">
                            {t("meter.noReadings")}
                          </p>
                        )}
                      </Link>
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
