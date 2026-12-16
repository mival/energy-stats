import { ConfirmButton } from "@/components/confirm-button";
import { Button, Card, Field, Input } from "@/components/ui";
import type { Translate } from "@/i18n";
import type { AdvancePayment, Meter, MeterPrice } from "@/server/db/schema";
import {
  addAdvance,
  addPrice,
  deleteAdvance,
  deletePrice,
} from "../../actions";

/** Forms for the prices and the advance payments of one meter. */
export function PricesCard({
  t,
  meter,
  prices,
  advances,
  money,
  unitMoney,
  formatDay,
  today,
}: {
  t: Translate;
  meter: Meter;
  prices: MeterPrice[];
  advances: AdvancePayment[];
  money: (n: number) => string;
  /** Money with up to 4 decimals, for unit prices. */
  unitMoney: (n: number) => string;
  formatDay: (isoDay: string) => string;
  today: string;
}) {
  const remove = (label: string) => (
    <ConfirmButton
      message={t("common.confirmDelete")}
      confirmLabel={t("common.delete")}
      cancelLabel={t("common.cancel")}
      icon="bin"
    >
      {label}
    </ConfirmButton>
  );
  return (
    <Card>
      <h2 id="costs" className="mb-1 scroll-mt-4 font-medium">
        {t("costs.title")}
      </h2>
      <p className="mb-4 text-sm text-muted">{t("costs.help")}</p>
      <div className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="prices-title">
          <h3 id="prices-title" className="mb-2 text-sm font-medium">
            {t("costs.prices")}
          </h3>
          {prices.length === 0 ? (
            <p className="mb-2 text-sm text-muted">{t("costs.noPrices")}</p>
          ) : (
            <ul className="mb-3 divide-y divide-border text-sm">
              {prices.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-1"
                >
                  <span className="tabular-nums">
                    {formatDay(p.validFrom)}:{" "}
                    {meter.dualTariff ? `${t("tariff.high")} ` : ""}
                    {unitMoney(p.unitPrice)}/{meter.unit}
                    {meter.dualTariff && p.unitPriceLow !== null
                      ? `, ${t("tariff.low")} ${unitMoney(p.unitPriceLow)}/${meter.unit}`
                      : ""}
                    {p.fixedPerMonth > 0 ? ` + ${money(p.fixedPerMonth)}` : ""}
                    {p.estimated ? (
                      <span className="text-muted">
                        {" "}
                        ({t("costs.estimatedShort")})
                      </span>
                    ) : null}
                  </span>
                  <form action={deletePrice}>
                    <input type="hidden" name="meterId" value={meter.id} />
                    <input type="hidden" name="id" value={p.id} />
                    {remove(t("common.delete"))}
                  </form>
                </li>
              ))}
            </ul>
          )}
          <form action={addPrice} className="grid gap-2 sm:grid-cols-3">
            <input type="hidden" name="meterId" value={meter.id} />
            <Field label={t("costs.validFrom")}>
              <Input
                type="date"
                name="validFrom"
                required
                defaultValue={today}
              />
            </Field>
            <Field label={t("costs.unitPrice", { unit: meter.unit })}>
              <Input
                name="unitPrice"
                inputMode="decimal"
                pattern="[0-9 ]*[.,]?[0-9]*"
                required
              />
            </Field>
            {meter.dualTariff ? (
              <Field label={t("costs.unitPriceLow", { unit: meter.unit })}>
                <Input
                  name="unitPriceLow"
                  inputMode="decimal"
                  pattern="[0-9 ]*[.,]?[0-9]*"
                />
              </Field>
            ) : null}
            <Field label={t("costs.fixedPerMonth")}>
              <Input
                name="fixedPerMonth"
                inputMode="decimal"
                pattern="[0-9 ]*[.,]?[0-9]*"
              />
            </Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" name="estimated" />
              {t("costs.estimatedValue")}
            </label>
            <div>
              <Button variant="secondary">{t("common.add")}</Button>
            </div>
          </form>
        </section>

        <section aria-labelledby="advances-title">
          <h3 id="advances-title" className="mb-2 text-sm font-medium">
            {t("costs.advances")}
          </h3>
          {advances.length === 0 ? (
            <p className="mb-2 text-sm text-muted">{t("costs.noAdvances")}</p>
          ) : (
            <ul className="mb-3 divide-y divide-border text-sm">
              {advances.map((a) => (
                <li
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-1"
                >
                  <span className="tabular-nums">
                    {formatDay(a.validFrom)}: {money(a.perMonth)}
                    {a.estimated ? (
                      <span className="text-muted">
                        {" "}
                        ({t("costs.estimatedShort")})
                      </span>
                    ) : null}
                  </span>
                  <form action={deleteAdvance}>
                    <input type="hidden" name="meterId" value={meter.id} />
                    <input type="hidden" name="id" value={a.id} />
                    {remove(t("common.delete"))}
                  </form>
                </li>
              ))}
            </ul>
          )}
          <form action={addAdvance} className="grid gap-2 sm:grid-cols-2">
            <input type="hidden" name="meterId" value={meter.id} />
            <Field label={t("costs.validFrom")}>
              <Input
                type="date"
                name="validFrom"
                required
                defaultValue={today}
              />
            </Field>
            <Field label={t("costs.perMonth")}>
              <Input
                name="perMonth"
                inputMode="decimal"
                pattern="[0-9 ]*[.,]?[0-9]*"
                required
              />
            </Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" name="estimated" />
              {t("costs.estimatedValue")}
            </label>
            <div>
              <Button variant="secondary">{t("common.add")}</Button>
            </div>
          </form>
        </section>
      </div>
    </Card>
  );
}
