import { ConfirmButton } from "@/components/confirm-button";
import { Button, Card, Field, Input } from "@/components/ui";
import type { Translate } from "@/i18n";
import type { Invoice, Meter } from "@/server/db/schema";
import { addInvoice, deleteInvoice } from "../../actions";

const DECIMAL = "[0-9 ]*[.,]?[0-9]*";

/** The real invoices of one meter: list and a form to add one. */
export function InvoicesCard({
  t,
  meter,
  invoices,
  money,
  number,
  formatDay,
}: {
  t: Translate;
  meter: Meter;
  invoices: Invoice[];
  money: (n: number) => string;
  number: (n: number) => string;
  formatDay: (isoDay: string) => string;
}) {
  return (
    <Card>
      <h2 id="invoices" className="mb-1 scroll-mt-4 font-medium">
        {t("invoice.title")}
      </h2>
      <p className="mb-4 text-sm text-muted">{t("invoice.help")}</p>
      {invoices.length === 0 ? (
        <p className="mb-3 text-sm text-muted">{t("invoice.none")}</p>
      ) : (
        <ul className="mb-4 divide-y divide-border text-sm">
          {invoices.map((i) => (
            <li
              key={i.id}
              className="flex flex-wrap items-center justify-between gap-2 py-1"
            >
              <span className="tabular-nums">
                {formatDay(i.periodFrom)} – {formatDay(i.periodTo)}:{" "}
                {money(i.total)}
                {i.consumption !== null
                  ? `, ${number(i.consumption)} ${meter.unit}`
                  : ""}
                {i.note ? (
                  <span className="text-muted"> · {i.note}</span>
                ) : null}
              </span>
              <form action={deleteInvoice}>
                <input type="hidden" name="meterId" value={meter.id} />
                <input type="hidden" name="id" value={i.id} />
                <ConfirmButton
                  message={t("common.confirmDelete")}
                  confirmLabel={t("common.delete")}
                  cancelLabel={t("common.cancel")}
                  icon="bin"
                >
                  {t("common.delete")}
                </ConfirmButton>
              </form>
            </li>
          ))}
        </ul>
      )}
      <form action={addInvoice} className="grid gap-2 sm:grid-cols-3">
        <input type="hidden" name="meterId" value={meter.id} />
        <Field label={t("invoice.from")}>
          <Input type="date" name="periodFrom" required />
        </Field>
        <Field label={t("invoice.to")}>
          <Input type="date" name="periodTo" required />
        </Field>
        <Field label={t("invoice.total")}>
          <Input name="total" inputMode="decimal" pattern={DECIMAL} required />
        </Field>
        <Field label={t("invoice.consumption", { unit: meter.unit })}>
          <Input name="consumption" inputMode="decimal" pattern={DECIMAL} />
        </Field>
        <Field label={t("invoice.advancesPaid")}>
          <Input name="advancesPaid" inputMode="decimal" pattern={DECIMAL} />
        </Field>
        <Field label={t("invoice.note")}>
          <Input name="note" maxLength={500} />
        </Field>
        <div>
          <Button variant="secondary">{t("common.add")}</Button>
        </div>
      </form>
    </Card>
  );
}
