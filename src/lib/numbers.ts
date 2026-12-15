/** Reads a number typed by a person: spaces and a decimal comma are allowed. Empty = null. */
export function parseTypedNumber(value: unknown): number | null {
  const text = String(value ?? "")
    .trim()
    .replace(/\s/g, "")
    .replace(",", ".");
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : Number.NaN;
}
