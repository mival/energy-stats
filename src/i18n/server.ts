import "server-only";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/server/auth/session";
import { defaultLocale, isLocale, type Locale, translator } from ".";

export const LOCALE_COOKIE = "locale";

/** The language of the user. A logged-in user has it in the profile. Others have a cookie. */
export async function getLocale(): Promise<Locale> {
  const user = await getCurrentUser();
  if (user && isLocale(user.locale)) return user.locale;
  const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(fromCookie) ? fromCookie : defaultLocale;
}

export async function getT() {
  const locale = await getLocale();
  return { locale, t: translator(locale) };
}
