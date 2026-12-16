"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";
import { Button, Field, Input, Notice } from "@/components/ui";
import { deviceOcrAvailable, readMeterOnDevice } from "@/lib/device-ocr";
import { shrinkPhoto } from "@/lib/image";
import { addToOutbox, isNetworkError } from "@/lib/outbox";
import { type SaveState, saveReadings } from "./actions";

export type FormMeter = {
  id: number;
  name: string;
  kind: "electricity" | "gas" | "water";
  kindLabel: string;
  unit: string;
  decimals: number;
  dualTariff: boolean;
  lastValue: number | null;
  /** Time of the last reading in ms, for the live difference. */
  lastAt: number | null;
  lastText: string | null;
};

export type FormLabels = Record<
  | "readAt"
  | "value"
  | "note"
  | "photo"
  | "reading"
  | "readOnDevice"
  | "readOnServer"
  | "readFailed"
  | "replacement"
  | "oldFinal"
  | "newStart"
  | "force"
  | "since"
  | "valueHigh"
  | "valueLow"
  | "oldFinalLow"
  | "lower"
  | "addNote"
  | "queued"
  | "save",
  string
>;

const initial: SaveState = { status: "idle" };

export function ReadingsForm({
  userId,
  placeId,
  meters,
  labels,
  defaultReadAt,
  serverOcr,
  locale,
}: {
  /** The outbox keeps readings of each user apart. */
  userId: number;
  placeId: number;
  meters: FormMeter[];
  labels: FormLabels;
  defaultReadAt: string;
  serverOcr: boolean;
  locale: string;
}) {
  const [state, formAction, pending] = useActionState(
    async (prev: SaveState, data: FormData): Promise<SaveState> => {
      // Without a network, the outbox keeps the readings. The app sends them later.
      if (!navigator.onLine) {
        await addToOutbox(userId, data);
        return { status: "saved", message: labels.queued };
      }
      try {
        return await saveReadings(prev, data);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        await addToOutbox(userId, data);
        return { status: "saved", message: labels.queued };
      }
    },
    initial,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [saveCount, setSaveCount] = useState(0);
  const warnings = state.warnings ?? {};
  const hasWarnings = Object.keys(warnings).length > 0;

  // The page can come from the offline copy. Then the time from the server is old.
  useEffect(() => {
    const input = formRef.current?.elements.namedItem("readAt");
    if (input instanceof HTMLInputElement && input.value === defaultReadAt) {
      const now = new Date();
      now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
      input.value = now.toISOString().slice(0, 16);
    }
  }, [defaultReadAt]);

  useEffect(() => {
    if (state.status === "saved") {
      formRef.current?.reset();
      setSaveCount((n) => n + 1);
    }
  }, [state]);

  return (
    <form
      ref={formRef}
      // onSubmit instead of action: React resets a form after an action, also after an error.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="flex flex-col gap-4"
    >
      <input type="hidden" name="placeId" value={placeId} />
      {state.message ? (
        <Notice kind={state.status === "saved" ? "ok" : "warning"}>
          {state.message}
        </Notice>
      ) : null}
      <Field label={labels.readAt} className="max-w-xs">
        <Input
          type="datetime-local"
          name="readAt"
          required
          defaultValue={defaultReadAt}
        />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        {meters.map((meter) => (
          <MeterInput
            key={`${meter.id}-${saveCount}`}
            meter={meter}
            labels={labels}
            warning={warnings[meter.id]}
            serverOcr={serverOcr}
            locale={locale}
          />
        ))}
      </div>
      {hasWarnings ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="force" />
          {labels.force}
        </label>
      ) : null}
      <div>
        <Button disabled={pending}>{labels.save}</Button>
      </div>
    </form>
  );
}

function MeterInput({
  meter,
  labels,
  warning,
  serverOcr,
  locale,
}: {
  meter: FormMeter;
  labels: FormLabels;
  warning?: string;
  serverOcr: boolean;
  locale: string;
}) {
  const valueRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState("manual");
  const [status, setStatus] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [replacement, setReplacement] = useState(false);
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState("");
  const [showNote, setShowNote] = useState(false);
  const delta = liveDelta(meter, typed, replacement, locale, labels);

  async function onPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const original = event.target.files?.[0];
    if (!original) return;
    setBusy(true);
    setStatus(labels.reading);
    try {
      const photo = await shrinkPhoto(original);
      // Put the smaller photo into the input, so that the form sends it with the reading.
      const transfer = new DataTransfer();
      transfer.items.add(photo);
      if (photoRef.current) photoRef.current.files = transfer.files;
      setPreview((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(photo);
      });

      const hint = {
        kind: meter.kind,
        unit: meter.unit,
        decimals: meter.decimals,
        lastValue: meter.lastValue,
      };
      let result: { value: number | null; confident: boolean } | null = null;
      let where: "device" | "server" | null = null;
      if (await deviceOcrAvailable()) {
        result = await readMeterOnDevice(photo, hint).catch(() => null);
        where = "device";
      }
      if ((!result || result.value === null) && serverOcr) {
        const body = new FormData();
        body.set("image", photo);
        body.set("meterId", String(meter.id));
        const response = await fetch("/api/ocr", { method: "POST", body });
        result = response.ok ? await response.json() : null;
        where = "server";
      }
      if (result && result.value !== null && valueRef.current) {
        valueRef.current.value = String(result.value);
        setTyped(String(result.value));
        setSource(where === "device" ? "photo_device" : "photo_server");
        setStatus(
          where === "device" ? labels.readOnDevice : labels.readOnServer,
        );
        valueRef.current.focus();
      } else {
        setStatus(labels.readFailed);
      }
    } catch {
      setStatus(labels.readFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="rounded-lg border border-border bg-surface p-4">
      <legend className="px-1 font-medium">
        {meter.name}{" "}
        <span className="text-sm font-normal text-muted">
          · {meter.kindLabel}
        </span>
      </legend>
      {meter.lastText ? (
        <p className="mb-2 text-sm text-muted">{meter.lastText}</p>
      ) : null}
      <input type="hidden" name={`source_${meter.id}`} value={source} />
      <div className="flex flex-col gap-3">
        {replacement ? (
          <Field label={`${labels.oldFinal} (${meter.unit})`}>
            <Input name={`oldFinal_${meter.id}`} inputMode="decimal" required />
          </Field>
        ) : null}
        {replacement && meter.dualTariff ? (
          <Field label={`${labels.oldFinalLow} (${meter.unit})`}>
            <Input
              name={`oldFinalLow_${meter.id}`}
              inputMode="decimal"
              required
            />
          </Field>
        ) : null}
        <Field
          label={`${replacement ? labels.newStart : meter.dualTariff ? labels.valueHigh : labels.value} (${meter.unit})`}
        >
          <Input
            ref={valueRef}
            name={`value_${meter.id}`}
            inputMode="decimal"
            autoComplete="off"
            pattern="[0-9 ]*[.,]?[0-9]*"
            className="text-lg tabular-nums"
            onChange={(e) => setTyped(e.target.value)}
            aria-describedby={delta ? `delta-${meter.id}` : undefined}
          />
        </Field>
        {delta ? (
          <p
            id={`delta-${meter.id}`}
            className={`-mt-2 text-sm ${delta.problem ? "text-danger" : "text-muted"}`}
          >
            {delta.text}
          </p>
        ) : null}
        {meter.dualTariff ? (
          <Field label={`${labels.valueLow} (${meter.unit})`}>
            <Input
              name={`valueLow_${meter.id}`}
              inputMode="decimal"
              autoComplete="off"
              pattern="[0-9 ]*[.,]?[0-9]*"
              className="text-lg tabular-nums"
            />
          </Field>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-accent px-4 py-2 font-medium text-accent hover:bg-background has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
            {labels.photo}
            <input
              ref={photoRef}
              type="file"
              name={`photo_${meter.id}`}
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={onPhoto}
              disabled={busy}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name={`replacement_${meter.id}`}
              checked={replacement}
              onChange={(e) => setReplacement(e.target.checked)}
            />
            {labels.replacement}
          </label>
        </div>
        {status ? (
          <p className="text-sm text-muted" aria-live="polite">
            {status}
          </p>
        ) : null}
        {preview ? (
          // biome-ignore lint/performance/noImgElement: a local blob preview, not a page image
          <img
            src={preview}
            alt=""
            className="max-h-48 w-auto rounded-md object-contain"
          />
        ) : null}
        {warning ? <p className="text-sm text-danger">{warning}</p> : null}
        {showNote ? (
          <Field label={labels.note}>
            <Input name={`note_${meter.id}`} autoFocus />
          </Field>
        ) : (
          <button
            type="button"
            className="self-start text-sm text-accent hover:underline cursor-pointer"
            onClick={() => setShowNote(true)}
          >
            {labels.addNote}
          </button>
        )}
      </div>
    </fieldset>
  );
}

/** The difference to the last reading while the user types. Null when there is nothing to show. */
function liveDelta(
  meter: FormMeter,
  typed: string,
  replacement: boolean,
  locale: string,
  labels: FormLabels,
): { text: string; problem: boolean } | null {
  if (replacement || meter.lastValue === null || meter.lastAt === null)
    return null;
  const value = Number(typed.replace(/\s/g, "").replace(",", "."));
  if (!typed.trim() || !Number.isFinite(value)) return null;
  const diff = value - meter.lastValue;
  if (diff < 0) return { text: labels.lower, problem: true };
  const days = Math.max(
    0,
    Math.round((Date.now() - meter.lastAt) / 86_400_000),
  );
  const text = labels.since
    .replace(
      "{value}",
      new Intl.NumberFormat(locale, {
        maximumFractionDigits: meter.decimals,
      }).format(diff),
    )
    .replace("{unit}", meter.unit)
    .replace("{days}", String(days));
  return { text, problem: false };
}
