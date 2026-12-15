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
import { type SaveState, saveReadings } from "./actions";

export type FormMeter = {
  id: number;
  name: string;
  kind: "electricity" | "gas" | "water";
  kindLabel: string;
  unit: string;
  decimals: number;
  lastValue: number | null;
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
  | "save",
  string
>;

const initial: SaveState = { status: "idle" };

export function ReadingsForm({
  placeId,
  meters,
  labels,
  defaultReadAt,
  serverOcr,
}: {
  placeId: number;
  meters: FormMeter[];
  labels: FormLabels;
  defaultReadAt: string;
  serverOcr: boolean;
}) {
  const [state, formAction, pending] = useActionState(saveReadings, initial);
  const formRef = useRef<HTMLFormElement>(null);
  const [saveCount, setSaveCount] = useState(0);
  const warnings = state.warnings ?? {};
  const hasWarnings = Object.keys(warnings).length > 0;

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
}: {
  meter: FormMeter;
  labels: FormLabels;
  warning?: string;
  serverOcr: boolean;
}) {
  const valueRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState("manual");
  const [status, setStatus] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [replacement, setReplacement] = useState(false);
  const [busy, setBusy] = useState(false);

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
        <Field
          label={`${replacement ? labels.newStart : labels.value} (${meter.unit})`}
        >
          <Input
            ref={valueRef}
            name={`value_${meter.id}`}
            inputMode="decimal"
            autoComplete="off"
            className="text-lg tabular-nums"
          />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-background">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-4 w-4"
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
        <Field label={labels.note}>
          <Input name={`note_${meter.id}`} />
        </Field>
      </div>
    </fieldset>
  );
}
