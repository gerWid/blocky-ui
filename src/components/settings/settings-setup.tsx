"use client";

import { SectionCard } from "~/components/settings/editors";
import { useT } from "~/i18n/provider";

const EXAMPLE = `servers:
  home:
    url: http://blocky:4000
    blockyConfig:
      file: /blocky/config.yml
      pathMap:
        /app/config: /blocky
      container: blocky
auth:
  password: file:/run/secrets/blocky_ui_password`;

/** Explains how to enable configuration editing when no server allows it. */
export function SettingsSetup() {
  const t = useT().settings.setup;
  return (
    <SectionCard title={t.title} description={t.description}>
      <pre className="overflow-x-auto rounded-md border bg-muted/30 p-4 font-mono text-xs">
        {EXAMPLE}
      </pre>
      <ul className="list-inside list-disc space-y-1 text-sm text-muted-foreground">
        <li>{t.mount}</li>
        <li>{t.docker}</li>
        <li>{t.password}</li>
      </ul>
    </SectionCard>
  );
}
