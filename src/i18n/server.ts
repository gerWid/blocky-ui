import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, resolveLocale } from "~/i18n/locales";

export async function getLocale() {
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  return resolveLocale(
    cookieStore.get(LOCALE_COOKIE)?.value,
    headerList.get("accept-language"),
  );
}
