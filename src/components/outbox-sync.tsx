"use client";

import { useEffect, useState } from "react";
import { saveReadings } from "@/app/(app)/places/[id]/read/actions";
import {
  isNetworkError,
  outboxEntries,
  removeFromOutbox,
  toFormData,
} from "@/lib/outbox";
import { Notice } from "./ui";

let running = false;

/**
 * Sends the readings from the outbox when the browser is online: at page load and at the "online" event.
 * It shows how many readings wait. A reading with a warning (for example a low value) goes with "force":
 * the user typed it on purpose.
 */
export function OutboxSync({
  userId,
  waitingLabel,
  failedLabel,
}: {
  userId: number;
  /** Text with {n}. */
  waitingLabel: string;
  failedLabel: string;
}) {
  const [waiting, setWaiting] = useState(0);
  const [failed, setFailed] = useState(0);

  useEffect(() => {
    if (!("indexedDB" in window)) return;
    const count = async () => setWaiting((await outboxEntries(userId)).length);
    const flush = async () => {
      await count();
      if (running || !navigator.onLine) return;
      running = true;
      let errors = 0;
      try {
        for (const entry of await outboxEntries(userId)) {
          const data = toFormData(entry);
          data.set("force", "on");
          try {
            const result = await saveReadings({ status: "idle" }, data);
            if (result.status === "saved") {
              await removeFromOutbox(entry.id as number);
            } else {
              errors++;
            }
          } catch (error) {
            if (isNetworkError(error)) break;
            errors++;
          }
        }
      } finally {
        running = false;
        setFailed(errors);
        await count();
      }
    };
    flush();
    window.addEventListener("online", flush);
    window.addEventListener("outbox-change", count);
    return () => {
      window.removeEventListener("online", flush);
      window.removeEventListener("outbox-change", count);
    };
  }, [userId]);

  if (waiting === 0) return null;
  return (
    <Notice kind="warning">
      {waitingLabel.replace("{n}", String(waiting))}
      {failed > 0 ? ` ${failedLabel}` : ""}
    </Notice>
  );
}
