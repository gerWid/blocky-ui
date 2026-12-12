import { describe, expect, it } from "vitest";
import { resolveLocale } from "~/i18n/locales";

describe("resolveLocale", () => {
  it.each([
    ["de", "en-US,en;q=0.9", "de"],
    ["en", "de-DE,de;q=0.9", "en"],
    [undefined, "de-DE,de;q=0.9,en;q=0.8", "de"],
    [undefined, "fr-FR,de;q=0.5", "de"],
    [undefined, "fr-FR", "en"],
    ["xx", null, "en"],
  ])("saved %s with %s gives %s", (saved, header, expected) => {
    expect(resolveLocale(saved, header)).toBe(expected);
  });
});
