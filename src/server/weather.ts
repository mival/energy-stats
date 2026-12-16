import "server-only";
import { and, asc, eq, gte, max, min } from "drizzle-orm";
import type { WeatherDay } from "@/lib/weather";
import { db } from "./db/client";
import { weatherDays } from "./db/schema";
import { env } from "./env";

// The archive has the data of a day after some days.
const ARCHIVE_DELAY_DAYS = 6;
const DAY_MS = 24 * 60 * 60 * 1000;

export function weatherEnabled(): boolean {
  return env().WEATHER_ENABLED;
}

function isoDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function addDays(day: string, n: number) {
  return isoDay(new Date(new Date(`${day}T12:00:00Z`).getTime() + n * DAY_MS));
}

/** Rounded to 2 decimals (about 1 km). The app sends only this to Open-Meteo. */
function locationKey(latitude: number, longitude: number) {
  return `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
}

async function download(key: string, from: string, to: string) {
  const [latitude, longitude] = key.split(",");
  const apiKey = env().OPEN_METEO_API_KEY;
  const url = new URL(
    apiKey
      ? "https://customer-archive-api.open-meteo.com/v1/archive"
      : "https://archive-api.open-meteo.com/v1/archive",
  );
  url.search = new URLSearchParams({
    latitude,
    longitude,
    start_date: from,
    end_date: to,
    daily: "temperature_2m_mean",
    timezone: process.env.TZ || "Europe/Prague",
    ...(apiKey ? { apikey: apiKey } : {}),
  }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Open-Meteo: HTTP ${response.status}`);
  const json = (await response.json()) as {
    daily?: { time?: string[]; temperature_2m_mean?: (number | null)[] };
  };
  const time = json.daily?.time ?? [];
  const temps = json.daily?.temperature_2m_mean ?? [];
  const rows = time
    .map((day, i) => ({ location: key, day, tempMean: temps[i] }))
    .filter(
      (r): r is { location: string; day: string; tempMean: number } =>
        typeof r.tempMean === "number",
    );
  for (let i = 0; i < rows.length; i += 1000) {
    await db()
      .insert(weatherDays)
      .values(rows.slice(i, i + 1000))
      .onConflictDoNothing();
  }
}

const running = new Map<string, Promise<void>>();

/** Downloads the days that the cache does not have yet: before the first and after the last cached day. */
async function fill(key: string, from: string, to: string) {
  const [range] = await db()
    .select({ first: min(weatherDays.day), last: max(weatherDays.day) })
    .from(weatherDays)
    .where(eq(weatherDays.location, key));
  if (!range?.first || !range.last) {
    await download(key, from, to);
    return;
  }
  if (range.first > from) await download(key, from, addDays(range.first, -1));
  // A new download for the end only after some days, so not on each page view.
  if (range.last < addDays(to, -3))
    await download(key, addDays(range.last, 1), to);
}

/**
 * Daily mean temperatures from `from` to some days before today, from the cache or from Open-Meteo.
 * Returns an empty list when the download fails.
 */
export async function weatherOf(
  latitude: number,
  longitude: number,
  from: string,
): Promise<WeatherDay[]> {
  const key = locationKey(latitude, longitude);
  const to = isoDay(new Date(Date.now() - ARCHIVE_DELAY_DAYS * DAY_MS));
  try {
    let job = running.get(key);
    if (!job) {
      job = fill(key, from, to).finally(() => running.delete(key));
      running.set(key, job);
    }
    await job;
  } catch (error) {
    console.warn("Weather download failed:", error);
  }
  return db()
    .select({ day: weatherDays.day, tempMean: weatherDays.tempMean })
    .from(weatherDays)
    .where(and(eq(weatherDays.location, key), gte(weatherDays.day, from)))
    .orderBy(asc(weatherDays.day));
}
