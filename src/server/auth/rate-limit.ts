import "server-only";

// Limit for failed logins. The app runs as one process, so memory is enough.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;

const failures = new Map<string, number[]>();

function recent(key: string, now: number) {
  const list = (failures.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length === 0) failures.delete(key);
  else failures.set(key, list);
  return list;
}

/** True when the key has too many failed logins in the last 15 minutes. */
export function isBlocked(keys: string[], now = Date.now()) {
  return keys.some((key) => recent(key, now).length >= MAX_FAILURES);
}

export function recordFailure(keys: string[], now = Date.now()) {
  for (const key of keys) {
    failures.set(key, [...recent(key, now), now]);
  }
}

export function clearFailures(keys: string[]) {
  for (const key of keys) failures.delete(key);
}
