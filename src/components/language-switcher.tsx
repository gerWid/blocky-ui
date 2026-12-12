"use client";

import { Languages } from "lucide-react";
import { useCallback } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import type { Locale } from "~/i18n/locales";
import { LOCALES } from "~/i18n/locales";
import { useLocale, useT } from "~/i18n/provider";

const names: Record<Locale, string> = { en: "English", de: "Deutsch" };

function isLocale(value: string): value is Locale {
  return LOCALES.some((locale) => locale === value);
}

export function LanguageSwitcher() {
  const { locale, setLocale } = useLocale();
  const t = useT();
  const change = useCallback(
    (value: string) => {
      if (isLocale(value)) {
        setLocale(value);
      }
    },
    [setLocale],
  );
  return (
    <Select value={locale} onValueChange={change}>
      <SelectTrigger
        size="sm"
        aria-label={t.common.language}
        className="w-auto"
      >
        <Languages className="size-4" />
        <SelectValue>{names[locale]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {LOCALES.map((option) => (
          <SelectItem key={option} value={option}>
            {names[option]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
