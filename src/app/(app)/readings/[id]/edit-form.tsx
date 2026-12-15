"use client";

import { startTransition, useActionState, useState } from "react";
import { Button, Field, Input, Notice } from "@/components/ui";
import { type EditState, updateReading } from "../actions";

export type EditLabels = Record<
  | "readAt"
  | "value"
  | "replacement"
  | "oldFinal"
  | "newStart"
  | "note"
  | "force"
  | "save",
  string
>;

export function EditReadingForm({
  readingId,
  unit,
  defaults,
  labels,
}: {
  readingId: number;
  unit: string;
  defaults: {
    readAt: string;
    value: string;
    replacement: boolean;
    oldFinal: string;
    note: string;
  };
  labels: EditLabels;
}) {
  const [state, action, pending] = useActionState<EditState, FormData>(
    updateReading,
    {},
  );
  const [replacement, setReplacement] = useState(defaults.replacement);
  return (
    <form
      // onSubmit instead of action: React resets a form after an action, also after an error.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="readingId" value={readingId} />
      <Notice kind="warning">{state.message}</Notice>
      <Field label={labels.readAt}>
        <Input
          type="datetime-local"
          name="readAt"
          required
          defaultValue={defaults.readAt}
        />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="replacement"
          checked={replacement}
          onChange={(e) => setReplacement(e.target.checked)}
        />
        {labels.replacement}
      </label>
      {replacement ? (
        <Field label={`${labels.oldFinal} (${unit})`}>
          <Input
            name="oldFinal"
            inputMode="decimal"
            required
            defaultValue={defaults.oldFinal}
          />
        </Field>
      ) : null}
      <Field
        label={`${replacement ? labels.newStart : labels.value} (${unit})`}
      >
        <Input
          name="value"
          inputMode="decimal"
          required
          className="text-lg tabular-nums"
          defaultValue={defaults.value}
        />
      </Field>
      <Field label={labels.note}>
        <Input name="note" defaultValue={defaults.note} />
      </Field>
      {state.message ? (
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
