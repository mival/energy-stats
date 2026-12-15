import { cs, type MessageKey } from "./cs";
import { en } from "./en";

export const locales = ["cs", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "cs";
export type { MessageKey };

const dictionaries: Record<Locale, Record<MessageKey, string>> = { cs, en };

export function isLocale(value: unknown): value is Locale {
  return (
    typeof value === "string" && (locales as readonly string[]).includes(value)
  );
}

export type Translate = (
  key: MessageKey,
  params?: Record<string, string | number>,
) => string;

export function translator(locale: Locale): Translate {
  const dict = dictionaries[locale];
  return (key, params) => {
    let text = dict[key] ?? cs[key] ?? key;
    if (params) {
      for (const [name, value] of Object.entries(params)) {
        text = text.replaceAll(`{${name}}`, String(value));
      }
    }
    return text;
  };
}

/** The BCP 47 tag for Intl formatters. */
export function intlLocale(locale: Locale) {
  return locale === "cs" ? "cs-CZ" : "en-GB";
}

export function formatNumber(locale: Locale, value: number, maxDecimals = 3) {
  return new Intl.NumberFormat(intlLocale(locale), {
    maximumFractionDigits: maxDecimals,
  }).format(value);
}

export function formatDate(locale: Locale, date: Date) {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: "medium",
    timeZone: process.env.TZ || "Europe/Prague",
  }).format(date);
}
