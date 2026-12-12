"use client";

import type { ReactNode } from "react";
import { createContext, use, useMemo, useState } from "react";
import type { Locale } from "~/i18n/locales";
import { DEFAULT_LOCALE, LOCALE_COOKIE } from "~/i18n/locales";
import { de } from "~/i18n/messages/de";
import type { Messages } from "~/i18n/messages/en";
import { en } from "~/i18n/messages/en";

const dictionaries: Record<Locale, Messages> = { en, de };

const I18nContext = createContext<{
  locale: Locale;
  setLocale: (locale: Locale) => void;
}>({ locale: DEFAULT_LOCALE, setLocale: () => undefined });

export function I18nProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: ReactNode;
}) {
  const [locale, setLocaleState] = useState(initialLocale);
  const value = useMemo(
    () => ({
      locale,
      setLocale(next: Locale) {
        // biome-ignore lint/suspicious/noDocumentCookie: The server reads this cookie to render the chosen language.
        document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
        document.documentElement.lang = next;
        setLocaleState(next);
      },
    }),
    [locale],
  );
  return <I18nContext value={value}>{children}</I18nContext>;
}

export function useLocale() {
  return use(I18nContext);
}

/** Texts in the current language. Without a provider, English is used. */
export function useT() {
  return dictionaries[use(I18nContext).locale];
}
