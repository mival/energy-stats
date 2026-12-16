import "server-only";
import type { HassMonth } from "@/lib/hass";
import { env } from "./env";

const CACHE_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 10_000;
const cache = new Map<string, { at: number; months: HassMonth[] }>();

/** True when HASS_URL and HASS_TOKEN are set. */
export function hassEnabled(): boolean {
  const e = env();
  return Boolean(e.HASS_URL && e.HASS_TOKEN);
}

type StatRow = { start: number | string; change?: number | null };

/**
 * Asks Home Assistant for the monthly change of an entity over the WebSocket API
 * (recorder/statistics_during_period). Only long-term statistics have older months.
 */
function fetchMonths(entityId: string, from: Date): Promise<HassMonth[]> {
  const e = env();
  const url = `${(e.HASS_URL ?? "").replace(/\/+$/, "").replace(/^http/, "ws")}/api/websocket`;
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error("Home Assistant: timeout"));
    }, TIMEOUT_MS);
    const finish = (error: Error | null, months?: HassMonth[]) => {
      clearTimeout(timer);
      socket.close();
      if (error) reject(error);
      else resolve(months ?? []);
    };
    socket.addEventListener("error", () =>
      finish(new Error("Home Assistant: connection failed")),
    );
    socket.addEventListener("message", (event) => {
      let message: {
        type?: string;
        id?: number;
        success?: boolean;
        result?: Record<string, StatRow[]>;
        error?: { message?: string };
      };
      try {
        message = JSON.parse(String(event.data));
      } catch {
        return finish(new Error("Home Assistant: bad message"));
      }
      if (message.type === "auth_required") {
        socket.send(
          JSON.stringify({ type: "auth", access_token: e.HASS_TOKEN }),
        );
      } else if (message.type === "auth_invalid") {
        finish(new Error("Home Assistant: the token is not valid"));
      } else if (message.type === "auth_ok") {
        socket.send(
          JSON.stringify({
            id: 1,
            type: "recorder/statistics_during_period",
            start_time: from.toISOString(),
            statistic_ids: [entityId],
            period: "month",
            types: ["change"],
          }),
        );
      } else if (message.type === "result" && message.id === 1) {
        if (!message.success) {
          return finish(
            new Error(`Home Assistant: ${message.error?.message ?? "error"}`),
          );
        }
        const rows = message.result?.[entityId] ?? [];
        finish(
          null,
          rows
            .filter((r) => typeof r.change === "number")
            .map((r) => {
              const start = new Date(r.start);
              return {
                year: start.getFullYear(),
                month: start.getMonth(),
                change: r.change as number,
              };
            }),
        );
      }
    });
  });
}

/** Monthly change of an entity, from the cache (1 hour) or from Home Assistant. Null when the request fails. */
export async function hassMonths(
  entityId: string,
  from: Date,
): Promise<HassMonth[] | null> {
  const key = `${entityId}@${from.toISOString().slice(0, 7)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.months;
  try {
    const months = await fetchMonths(entityId, from);
    cache.set(key, { at: Date.now(), months });
    return months;
  } catch (error) {
    console.warn(String(error instanceof Error ? error.message : error));
    return null;
  }
}
