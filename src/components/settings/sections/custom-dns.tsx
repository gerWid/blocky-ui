"use client";

import { useCallback } from "react";
import type { KeyValueRow } from "~/components/settings/editors";
import {
  DurationField,
  fromRows,
  KeyValueEditor,
  rowProblems,
  SaveBar,
  SectionCard,
  SwitchField,
  toRows,
} from "~/components/settings/editors";
import {
  compact,
  useDraft,
  useSettings,
} from "~/components/settings/use-blocky-config";
import { useT } from "~/i18n/provider";
import { durationText, durationValue, isDurationInput } from "~/lib/duration";

export function CustomDnsSection() {
  const t = useT().settings;
  const c = t.customDns;
  const { config, save } = useSettings();
  const custom = config.customDNS ?? {};
  const mapping = custom.mapping ?? {};
  // Entries in newer formats stay untouched; the form only edits plain addresses.
  const complexEntries = Object.entries(mapping).filter(
    ([, value]) => typeof value !== "string" && typeof value !== "number",
  );
  const { draft, update, dirty, reset } = useDraft(() => ({
    mapping: toRows(mapping),
    rewrite: toRows(custom.rewrite),
    customTTL: durationText(custom.customTTL),
    filterUnmappedTypes: custom.filterUnmappedTypes ?? true,
  }));

  const setMapping = useCallback(
    (rows: KeyValueRow[]) => update({ ...draft, mapping: rows }),
    [draft, update],
  );
  const setRewrite = useCallback(
    (rows: KeyValueRow[]) => update({ ...draft, rewrite: rows }),
    [draft, update],
  );
  const setTtl = useCallback(
    (customTTL: string) => update({ ...draft, customTTL }),
    [draft, update],
  );
  const setFilter = useCallback(
    (filterUnmappedTypes: boolean) => update({ ...draft, filterUnmappedTypes }),
    [draft, update],
  );

  const mappingProblems = rowProblems(draft.mapping);
  const rewriteProblems = rowProblems(draft.rewrite);
  const problems = [
    mappingProblems.empty || rewriteProblems.empty ? t.problems.emptyRows : "",
    mappingProblems.duplicate || rewriteProblems.duplicate
      ? t.problems.duplicateNames
      : "",
    draft.customTTL.trim() && !isDurationInput(draft.customTTL)
      ? t.invalidDuration
      : "",
  ].filter(Boolean);

  const submit = useCallback(async () => {
    await save({
      customDNS: compact({
        ...custom,
        mapping: {
          ...fromRows(draft.mapping),
          ...Object.fromEntries(complexEntries),
        },
        rewrite:
          draft.rewrite.length || custom.rewrite
            ? fromRows(draft.rewrite)
            : undefined,
        customTTL: durationValue(draft.customTTL),
        filterUnmappedTypes: draft.filterUnmappedTypes,
      }),
    });
  }, [custom, complexEntries, draft, save]);

  return (
    <div className="space-y-6">
      <SectionCard title={c.recordsTitle} description={c.recordsDescription}>
        <KeyValueEditor
          rows={draft.mapping}
          onChange={setMapping}
          keyLabel={c.domain}
          valueLabel={c.addresses}
          keyPlaceholder="nas.example.com"
          valuePlaceholder="192.168.1.10"
          addLabel={c.addRecord}
        />
        {complexEntries.length ? (
          <p className="text-xs text-muted-foreground">
            {c.complexEntries(complexEntries.map(([name]) => name).join(", "))}
          </p>
        ) : null}
      </SectionCard>
      <SectionCard title={c.optionsTitle}>
        <DurationField
          id="custom-dns-ttl"
          label={c.ttl}
          description={c.ttlDescription}
          value={draft.customTTL}
          onChange={setTtl}
        />
        <SwitchField
          id="custom-dns-filter"
          label={c.filterUnmapped}
          description={c.filterUnmappedDescription}
          checked={draft.filterUnmappedTypes}
          onChange={setFilter}
        />
      </SectionCard>
      <SectionCard title={c.rewriteTitle} description={c.rewriteDescription}>
        <KeyValueEditor
          rows={draft.rewrite}
          onChange={setRewrite}
          keyLabel={c.rewriteFrom}
          valueLabel={c.rewriteTo}
          keyPlaceholder="example.com"
          valuePlaceholder="lan"
          addLabel={c.addRewrite}
        />
      </SectionCard>
      <SaveBar
        dirty={dirty}
        problems={problems}
        onSave={submit}
        onReset={reset}
      />
    </div>
  );
}
