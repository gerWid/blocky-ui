"use client";

import { Plus, Trash2 } from "lucide-react";
import type { ChangeEvent } from "react";
import { useCallback } from "react";
import type { KeyValueRow } from "~/components/settings/editors";
import {
  fromRows,
  KeyValueEditor,
  newId,
  rowProblems,
  SaveBar,
  SectionCard,
  SwitchField,
  TextField,
  toRows,
} from "~/components/settings/editors";
import {
  compact,
  useDraft,
  useSettings,
} from "~/components/settings/use-blocky-config";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { useT } from "~/i18n/provider";

const listSeparator = /\s*,\s*/u;
const orderPattern = /^\d+(?:\s*,\s*\d+)*$/u;

function splitList(value: string) {
  return value
    .split(listSeparator)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/** Keeps a table in the file once it exists, even when it becomes empty. */
function keepRows(rows: KeyValueRow[], original: unknown) {
  return rows.length || original ? fromRows(rows) : undefined;
}

export function ConditionalSection() {
  const t = useT().settings;
  const c = t.conditional;
  const { config, save } = useSettings();
  const conditional = config.conditional ?? {};
  const { draft, update, dirty, reset } = useDraft(() => ({
    mapping: toRows(conditional.mapping),
    rewrite: toRows(conditional.rewrite),
    fallbackUpstream: conditional.fallbackUpstream ?? false,
  }));
  const setMapping = useCallback(
    (mapping: KeyValueRow[]) => update({ ...draft, mapping }),
    [draft, update],
  );
  const setRewrite = useCallback(
    (rewrite: KeyValueRow[]) => update({ ...draft, rewrite }),
    [draft, update],
  );
  const setFallback = useCallback(
    (fallbackUpstream: boolean) => update({ ...draft, fallbackUpstream }),
    [draft, update],
  );
  const mappingProblems = rowProblems(draft.mapping);
  const rewriteProblems = rowProblems(draft.rewrite);
  const problems = [
    mappingProblems.empty || rewriteProblems.empty ? t.problems.emptyRows : "",
    mappingProblems.duplicate || rewriteProblems.duplicate
      ? t.problems.duplicateNames
      : "",
  ].filter(Boolean);
  const submit = useCallback(async () => {
    await save({
      conditional: compact({
        ...conditional,
        mapping: keepRows(draft.mapping, conditional.mapping),
        rewrite: keepRows(draft.rewrite, conditional.rewrite),
        fallbackUpstream: draft.fallbackUpstream,
      }),
    });
  }, [conditional, draft, save]);

  return (
    <div className="space-y-6">
      <SectionCard title={c.title} description={c.description}>
        <KeyValueEditor
          rows={draft.mapping}
          onChange={setMapping}
          keyLabel={c.domain}
          valueLabel={c.resolvers}
          keyPlaceholder="fritz.box"
          valuePlaceholder="192.168.178.1"
          addLabel={c.add}
        />
        <SwitchField
          id="conditional-fallback"
          label={c.fallback}
          description={c.fallbackDescription}
          checked={draft.fallbackUpstream}
          onChange={setFallback}
        />
      </SectionCard>
      <SectionCard title={c.rewriteTitle} description={c.rewriteDescription}>
        <KeyValueEditor
          rows={draft.rewrite}
          onChange={setRewrite}
          keyLabel={t.customDns.rewriteFrom}
          valueLabel={t.customDns.rewriteTo}
          keyPlaceholder="example.com"
          valuePlaceholder="fritz.box"
          addLabel={t.customDns.addRewrite}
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

export function ClientLookupSection() {
  const t = useT().settings;
  const c = t.clientLookup;
  const { config, save } = useSettings();
  const lookup = config.clientLookup ?? {};
  const { draft, update, dirty, reset } = useDraft(() => ({
    upstream: lookup.upstream ?? "",
    order: (lookup.singleNameOrder ?? []).join(", "),
    clients: Object.entries(lookup.clients ?? {}).map(
      ([key, ips]): KeyValueRow => ({
        id: newId(),
        key,
        value: (ips ?? []).join(", "),
      }),
    ),
  }));
  const setUpstream = useCallback(
    (upstream: string) => update({ ...draft, upstream }),
    [draft, update],
  );
  const setOrder = useCallback(
    (order: string) => update({ ...draft, order }),
    [draft, update],
  );
  const setClients = useCallback(
    (clients: KeyValueRow[]) => update({ ...draft, clients }),
    [draft, update],
  );
  const rows = rowProblems(draft.clients);
  const invalidOrder =
    Boolean(draft.order.trim()) && !orderPattern.test(draft.order.trim());
  const problems = [
    rows.empty ? t.problems.emptyRows : "",
    rows.duplicate ? t.problems.duplicateNames : "",
    invalidOrder ? c.invalidOrder : "",
  ].filter(Boolean);
  const submit = useCallback(async () => {
    const order = splitList(draft.order).map(Number);
    await save({
      clientLookup: compact({
        ...lookup,
        upstream: draft.upstream.trim() || undefined,
        singleNameOrder: order.length ? order : undefined,
        clients:
          draft.clients.length || lookup.clients
            ? Object.fromEntries(
                draft.clients.map((row) => [
                  row.key.trim(),
                  splitList(row.value),
                ]),
              )
            : undefined,
      }),
    });
  }, [draft, lookup, save]);

  return (
    <div className="space-y-6">
      <SectionCard title={c.title} description={c.description}>
        <TextField
          id="client-lookup-upstream"
          label={c.upstream}
          description={c.upstreamDescription}
          value={draft.upstream}
          placeholder="192.168.1.1"
          onChange={setUpstream}
        />
        <TextField
          id="client-lookup-order"
          label={c.order}
          description={c.orderDescription}
          value={draft.order}
          placeholder="2, 1"
          error={invalidOrder ? c.invalidOrder : undefined}
          onChange={setOrder}
        />
      </SectionCard>
      <SectionCard title={c.clientsTitle} description={c.clientsDescription}>
        <KeyValueEditor
          rows={draft.clients}
          onChange={setClients}
          keyLabel={c.name}
          valueLabel={c.addresses}
          keyPlaceholder="laptop"
          valuePlaceholder="192.168.1.29"
          addLabel={c.add}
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

interface BootstrapRow {
  id: string;
  upstream: string;
  ips: string;
}

function BootstrapLine({
  row,
  onChange,
  onRemove,
}: {
  row: BootstrapRow;
  onChange: (row: BootstrapRow) => void;
  onRemove: (id: string) => void;
}) {
  const t = useT().settings;
  const b = t.bootstrap;
  const changeUpstream = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onChange({ ...row, upstream: event.target.value }),
    [row, onChange],
  );
  const changeIps = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onChange({ ...row, ips: event.target.value }),
    [row, onChange],
  );
  const remove = useCallback(() => onRemove(row.id), [row.id, onRemove]);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
      <Input
        value={row.upstream}
        onChange={changeUpstream}
        aria-label={b.upstream}
        placeholder="https://1.1.1.1/dns-query"
        className="font-mono"
        aria-invalid={!row.upstream.trim() || undefined}
      />
      <Input
        value={row.ips}
        onChange={changeIps}
        aria-label={b.ips}
        placeholder={b.ipsPlaceholder}
        className="order-3 col-span-2 font-mono sm:order-none sm:col-span-1"
      />
      <Button
        variant="ghost"
        size="icon"
        aria-label={t.remove}
        onClick={remove}
      >
        <Trash2 />
      </Button>
    </li>
  );
}

export function BootstrapSection() {
  const t = useT().settings;
  const b = t.bootstrap;
  const { config, save } = useSettings();
  const entries = config.bootstrapDns;
  const { draft, update, dirty, reset } = useDraft(() => {
    let list: unknown[] = [];
    if (Array.isArray(entries)) {
      list = entries;
    } else if (entries) {
      list = [entries];
    }
    return list.flatMap((entry): BootstrapRow[] => {
      if (typeof entry === "string") {
        return [{ id: newId(), upstream: entry, ips: "" }];
      }
      if (entry && typeof entry === "object" && "upstream" in entry) {
        const ips = "ips" in entry && Array.isArray(entry.ips) ? entry.ips : [];
        return [
          {
            id: newId(),
            upstream: String(entry.upstream),
            ips: ips.map(String).join(", "),
          },
        ];
      }
      return [];
    });
  });
  const setRow = useCallback(
    (next: BootstrapRow) =>
      update(draft.map((row) => (row.id === next.id ? next : row))),
    [draft, update],
  );
  const removeRow = useCallback(
    (id: string) => update(draft.filter((row) => row.id !== id)),
    [draft, update],
  );
  const addRow = useCallback(
    () => update([...draft, { id: newId(), upstream: "", ips: "" }]),
    [draft, update],
  );
  const problems = draft.some((row) => !row.upstream.trim())
    ? [t.problems.emptyRows]
    : [];
  const submit = useCallback(async () => {
    await save({
      bootstrapDns: draft.length
        ? draft.map((row) => {
            const ips = splitList(row.ips);
            return ips.length
              ? { upstream: row.upstream.trim(), ips }
              : row.upstream.trim();
          })
        : undefined,
    });
  }, [draft, save]);

  return (
    <div className="space-y-6">
      <SectionCard title={b.title} description={b.description}>
        {draft.length ? (
          <>
            <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_2.25rem] gap-2 text-xs text-muted-foreground sm:grid">
              <span>{b.upstream}</span>
              <span>{b.ips}</span>
            </div>
            <ul className="space-y-3 sm:space-y-2">
              {draft.map((row) => (
                <BootstrapLine
                  key={row.id}
                  row={row}
                  onChange={setRow}
                  onRemove={removeRow}
                />
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{b.none}</p>
        )}
        <Button variant="outline" onClick={addRow}>
          <Plus />
          {b.add}
        </Button>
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
