import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { Card, PageTitle } from "@/components/ui";
import { formatDate } from "@/i18n";
import { getT } from "@/i18n/server";
import { toLocalInput } from "@/lib/dates";
import { requireUser } from "@/server/auth/session";
import { parseId, readingForUser } from "@/server/data/access";
import { readingHasPhoto } from "@/server/data/queries";
import { deleteReading } from "../actions";
import { EditReadingForm } from "./edit-form";

export default async function ReadingPage({
  params,
}: PageProps<"/readings/[id]">) {
  const user = await requireUser();
  const { t, locale } = await getT();
  const { reading, meter } = await readingForUser(
    user,
    parseId((await params).id),
  );
  const hasPhoto = await readingHasPhoto(reading.id);
  return (
    <>
      <p className="mb-1 text-sm">
        <Link
          href={`/meters/${meter.id}`}
          className="text-accent hover:underline"
        >
          {meter.name}
        </Link>
      </p>
      <PageTitle>
        {t("reading.edit")}{" "}
        <span className="text-base font-normal text-muted">
          {formatDate(locale, reading.readAt)} · {t(`source.${reading.source}`)}
        </span>
      </PageTitle>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <EditReadingForm
            readingId={reading.id}
            unit={meter.unit}
            dualTariff={meter.dualTariff}
            defaults={{
              readAt: toLocalInput(reading.readAt),
              value: String(reading.value),
              replacement: reading.type === "replacement",
              oldFinal: reading.oldMeterFinalValue?.toString() ?? "",
              valueLow: reading.valueLow?.toString() ?? "",
              oldFinalLow: reading.oldMeterFinalValueLow?.toString() ?? "",
              note: reading.note ?? "",
            }}
            labels={{
              readAt: t("reading.readAt"),
              value: t("meter.value"),
              replacement: t("reading.replacement"),
              oldFinal: t("reading.oldFinal"),
              valueHigh: t("reading.valueHigh"),
              valueLow: t("reading.valueLow"),
              oldFinalLow: t("reading.oldFinalLow"),
              newStart: t("reading.newStart"),
              note: t("common.note"),
              force: t("reading.force"),
              save: t("common.save"),
            }}
          />
        </Card>
        {hasPhoto ? (
          <Card>
            <a
              href={`/api/photos/${reading.id}`}
              target="_blank"
              rel="noreferrer"
            >
              {/* biome-ignore lint/performance/noImgElement: a private photo from our own route */}
              <img
                src={`/api/photos/${reading.id}`}
                alt={t("meter.photo")}
                className="max-h-96 w-full rounded-md object-contain"
              />
            </a>
          </Card>
        ) : null}
      </div>
      <Card className="mt-6 border-danger/40">
        <form action={deleteReading}>
          <input type="hidden" name="readingId" value={reading.id} />
          <ConfirmButton
            message={t("common.confirmDelete")}
            confirmLabel={t("common.delete")}
            cancelLabel={t("common.cancel")}
          >
            {t("reading.deleteReading")}
          </ConfirmButton>
        </form>
      </Card>
    </>
  );
}
