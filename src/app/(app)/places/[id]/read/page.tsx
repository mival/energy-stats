import Link from "next/link";
import { PageTitle } from "@/components/ui";
import { formatDate, formatNumber, intlLocale } from "@/i18n";
import { getT } from "@/i18n/server";
import { toLocalInput } from "@/lib/dates";
import { requireUser } from "@/server/auth/session";
import { parseId, placeForUser } from "@/server/data/access";
import { latestReadings, metersOfPlaces } from "@/server/data/queries";
import { serverOcrEnabled } from "@/server/ocr/claude";
import { type FormMeter, ReadingsForm } from "./readings-form";

export default async function ReadPage({
  params,
}: PageProps<"/places/[id]/read">) {
  const user = await requireUser();
  const { t, locale } = await getT();
  const place = await placeForUser(user, parseId((await params).id));
  const meters = (await metersOfPlaces([place.id])).filter((m) => m.active);
  const latest = await latestReadings(meters.map((m) => m.id));

  const formMeters: FormMeter[] = meters.map((m) => {
    const last = latest.get(m.id)?.[0];
    return {
      id: m.id,
      name: m.name,
      kind: m.kind,
      kindLabel: t(`kind.${m.kind}`),
      unit: m.unit,
      decimals: m.decimals,
      dualTariff: m.dualTariff,
      lastValue: last ? last.value : null,
      lastAt: last ? last.readAt.getTime() : null,
      lastText: last
        ? t("reading.last", {
            value:
              last.valueLow !== null && last.valueLow !== undefined
                ? `${t("tariff.high")} ${formatNumber(locale, last.value)} · ${t("tariff.low")} ${formatNumber(locale, last.valueLow)} ${m.unit}`
                : `${formatNumber(locale, last.value)} ${m.unit}`,
            date: formatDate(locale, last.readAt),
          })
        : null,
    };
  });

  return (
    <>
      <PageTitle>
        {t("reading.title")} · {place.name}
      </PageTitle>
      {formMeters.length === 0 ? (
        <p className="text-muted">
          <Link href={`/places/${place.id}`} className="text-accent underline">
            {t("places.newMeter")}
          </Link>
        </p>
      ) : (
        <ReadingsForm
          userId={user.id}
          placeId={place.id}
          meters={formMeters}
          defaultReadAt={toLocalInput(new Date())}
          serverOcr={serverOcrEnabled()}
          locale={intlLocale(locale)}
          labels={{
            readAt: t("reading.readAt"),
            value: t("meter.value"),
            note: t("common.note"),
            photo: t("reading.photo"),
            reading: t("reading.reading"),
            readOnDevice: t("reading.readOnDevice"),
            readOnServer: t("reading.readOnServer"),
            readFailed: t("reading.readFailed"),
            replacement: t("reading.replacement"),
            oldFinal: t("reading.oldFinal"),
            newStart: t("reading.newStart"),
            force: t("reading.force"),
            since: t("reading.since"),
            valueHigh: t("reading.valueHigh"),
            valueLow: t("reading.valueLow"),
            oldFinalLow: t("reading.oldFinalLow"),
            lower: t("reading.lower"),
            addNote: t("reading.addNote"),
            queued: t("outbox.queued"),
            save: t("common.save"),
          }}
        />
      )}
    </>
  );
}
