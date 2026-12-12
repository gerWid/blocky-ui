export const LOCALES = ["en", "de"] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_COOKIE = "blocky-ui-locale";
export const DEFAULT_LOCALE: Locale = "en";

function isLocale(value: string | undefined): value is Locale {
  return LOCALES.some((locale) => locale === value);
}

/** Uses the saved choice first, then the browser's preferred languages. */
export function resolveLocale(
  saved: string | undefined,
  acceptLanguage: string | null,
): Locale {
  if (isLocale(saved)) {
    return saved;
  }
  for (const part of acceptLanguage?.split(",") ?? []) {
    const language = part.split(";")[0]?.trim().slice(0, 2).toLowerCase();
    if (isLocale(language)) {
      return language;
    }
  }
  return DEFAULT_LOCALE;
}
