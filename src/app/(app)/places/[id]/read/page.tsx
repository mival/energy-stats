import Link from "next/link";
import { PageTitle } from "@/components/ui";
import { formatDate, formatNumber } from "@/i18n";
import { getT } from "@/i18n/server";
import { requireUser } from "@/server/auth/session";
import { parseId, placeForUser } from "@/server/data/access";
import { latestReadings, metersOfPlaces } from "@/server/data/queries";
import { serverOcrEnabled } from "@/server/ocr/claude";
import { type FormMeter, ReadingsForm } from "./readings-form";

/** The current time as a value for <input type="datetime-local"> in the server time zone. */
function localNow() {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: process.env.TZ || "Europe/Prague",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
  return parts.replace(" ", "T");
}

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
      lastValue: last ? last.value : null,
      lastText: last
        ? t("reading.last", {
            value: `${formatNumber(locale, last.value)} ${m.unit}`,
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
          placeId={place.id}
          meters={formMeters}
          defaultReadAt={localNow()}
          serverOcr={serverOcrEnabled()}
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
            save: t("common.save"),
          }}
        />
      )}
    </>
  );
}
