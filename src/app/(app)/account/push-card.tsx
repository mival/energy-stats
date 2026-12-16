"use client";

import { useEffect, useState } from "react";
import { Button, Card } from "@/components/ui";
import {
  deletePushSubscription,
  savePushSubscription,
  sendTestPush,
} from "./push-actions";

type State = "loading" | "unsupported" | "denied" | "off" | "on";

/** Turns on or off the push notifications of reading reminders for this device. */
export function PushCard({
  publicKey,
  labels,
}: {
  publicKey: string;
  labels: Record<
    | "title"
    | "hint"
    | "on"
    | "off"
    | "enable"
    | "disable"
    | "test"
    | "testSent"
    | "unsupported"
    | "denied"
    | "failed",
    string
  >;
}) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      setState("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setState("denied");
      return;
    }
    navigator.serviceWorker.ready
      .then((r) => r.pushManager.getSubscription())
      .then((s) => setState(s ? "on" : "off"))
      .catch(() => setState("unsupported"));
  }, []);

  async function enable() {
    setBusy(true);
    setMessage("");
    try {
      if ((await Notification.requestPermission()) !== "granted") {
        setState("denied");
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: publicKey,
      });
      if (await savePushSubscription(subscription.toJSON())) {
        setState("on");
      } else {
        await subscription.unsubscribe();
        setMessage(labels.failed);
      }
    } catch {
      setMessage(labels.failed);
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setMessage("");
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await deletePushSubscription(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    try {
      const n = await sendTestPush();
      setMessage(n > 0 ? labels.testSent : labels.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="mb-1 font-medium">{labels.title}</h2>
      <p className="mb-3 text-sm text-muted">{labels.hint}</p>
      {state === "unsupported" ? (
        <p className="text-sm text-muted">{labels.unsupported}</p>
      ) : state === "denied" ? (
        <p className="text-sm text-muted">{labels.denied}</p>
      ) : state === "loading" ? null : (
        <>
          <p className="mb-3 text-sm">
            {state === "on" ? labels.on : labels.off}
          </p>
          <div className="flex flex-wrap gap-2">
            {state === "on" ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={disable}
                >
                  {labels.disable}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={test}
                >
                  {labels.test}
                </Button>
              </>
            ) : (
              <Button type="button" disabled={busy} onClick={enable}>
                {labels.enable}
              </Button>
            )}
          </div>
        </>
      )}
      {message ? (
        <p role="status" className="mt-3 text-sm text-muted">
          {message}
        </p>
      ) : null}
    </Card>
  );
}
