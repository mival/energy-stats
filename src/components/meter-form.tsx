import type { Translate } from "@/i18n";
import type { Meter } from "@/server/db/schema";
import { meterKind } from "@/server/db/schema";
import { Button, Field, Input, Select } from "./ui";

const defaultUnits = { electricity: "kWh", gas: "m³", water: "m³" } as const;

export function MeterForm({
  t,
  action,
  hidden,
  meter,
  monthNames,
}: {
  t: Translate;
  action: (formData: FormData) => Promise<void>;
  hidden: Record<string, string | number>;
  meter?: Meter;
  /** Month names, January first. With them the form shows the start of the billing year. */
  monthNames?: string[];
}) {
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Field label={t("common.name")}>
        <Input name="name" required defaultValue={meter?.name} />
      </Field>
      <Field label={t("meter.kind")}>
        <Select name="kind" defaultValue={meter?.kind ?? "electricity"}>
          {meterKind.enumValues.map((k) => (
            <option key={k} value={k}>
              {t(`kind.${k}`)} ({defaultUnits[k]})
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("meter.unit")}>
        <Input
          name="unit"
          required
          defaultValue={meter?.unit ?? "kWh"}
          list="units"
        />
      </Field>
      <datalist id="units">
        <option value="kWh" />
        <option value="m³" />
        <option value="MWh" />
        <option value="GJ" />
      </datalist>
      <Field label={t("meter.serial")}>
        <Input name="serialNumber" defaultValue={meter?.serialNumber ?? ""} />
      </Field>
      <Field label={t("meter.decimals")}>
        <Input
          name="decimals"
          type="number"
          min={0}
          max={4}
          defaultValue={meter?.decimals ?? 0}
        />
      </Field>
      <Field label={t("meter.hassEntity")}>
        <Input
          name="hassEntityId"
          placeholder="sensor.energy_meter"
          defaultValue={meter?.hassEntityId ?? ""}
        />
      </Field>
      <Field label={t("meter.hassFactor")} hint={t("meter.hassFactorHint")}>
        <Input
          name="hassFactor"
          inputMode="decimal"
          pattern="[0-9 ]*[.,]?[0-9]*"
          defaultValue={String(meter?.hassFactor ?? 1)}
        />
      </Field>
      <Field label={t("meter.position")} hint={t("meter.positionHint")}>
        <Input
          name="position"
          type="number"
          min={0}
          defaultValue={meter?.position ?? 0}
        />
      </Field>
      {monthNames ? (
        <Field
          label={t("meter.billingStart")}
          hint={t("meter.billingStartHint")}
        >
          <Select
            name="billingStartMonth"
            defaultValue={meter?.billingStartMonth ?? 1}
          >
            {monthNames.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <label className="flex items-center gap-2 text-sm self-end pb-2">
        <input
          type="checkbox"
          name="dualTariff"
          defaultChecked={meter?.dualTariff ?? false}
        />
        {t("meter.dualTariff")}
      </label>
      {meter ? (
        <label className="flex items-center gap-2 text-sm self-end pb-2">
          <input type="checkbox" name="active" defaultChecked={meter.active} />
          {t("meter.active")}
        </label>
      ) : null}
      <div className="sm:col-span-2">
        <Button>{meter ? t("common.save") : t("common.add")}</Button>
      </div>
    </form>
  );
}
