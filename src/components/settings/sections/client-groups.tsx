"use client";

import { Plus, Trash2 } from "lucide-react";
import type { ChangeEvent, FormEvent } from "react";
import { useCallback, useState } from "react";
import { newId, SaveBar, SectionCard } from "~/components/settings/editors";
import { useDraft, useSettings } from "~/components/settings/use-blocky-config";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { useT } from "~/i18n/provider";

const DEFAULT = "default";

interface ClientRow {
  id: string;
  client: string;
  groups: string[];
}

function GroupToggle({
  group,
  active,
  onToggle,
}: {
  group: string;
  active: boolean;
  onToggle: (group: string) => void;
}) {
  const toggle = useCallback(() => onToggle(group), [group, onToggle]);
  return (
    <Button
      size="sm"
      variant={active ? "default" : "outline"}
      aria-pressed={active}
      onClick={toggle}
      className="font-mono"
    >
      {group}
    </Button>
  );
}

function ClientEntry({
  row,
  available,
  duplicate,
  onChange,
  onRemove,
}: {
  row: ClientRow;
  available: string[];
  duplicate: boolean;
  onChange: (row: ClientRow) => void;
  onRemove: (id: string) => void;
}) {
  const t = useT().settings.clients;
  const isDefault = row.client === DEFAULT;
  const changeClient = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onChange({ ...row, client: event.target.value }),
    [row, onChange],
  );
  const toggle = useCallback(
    (group: string) =>
      onChange({
        ...row,
        groups: row.groups.includes(group)
          ? row.groups.filter((entry) => entry !== group)
          : [...row.groups, group],
      }),
    [row, onChange],
  );
  const remove = useCallback(() => onRemove(row.id), [row.id, onRemove]);
  const unknown = row.groups.filter((group) => !available.includes(group));
  return (
    <li className="space-y-3 rounded-lg border p-4">
      <div className="flex items-center gap-2">
        {isDefault ? (
          <p className="flex-1 text-sm font-medium">{t.defaultClient}</p>
        ) : (
          <Input
            value={row.client}
            onChange={changeClient}
            aria-label={t.client}
            className="flex-1 font-mono"
            aria-invalid={duplicate || !row.client.trim() || undefined}
          />
        )}
        {isDefault ? null : (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t.remove}
            onClick={remove}
          >
            <Trash2 />
          </Button>
        )}
      </div>
      <fieldset aria-label={t.groupsFor(row.client)}>
        <div className="flex flex-wrap gap-2">
          {[...available, ...unknown].map((group) => (
            <GroupToggle
              key={group}
              group={group}
              active={row.groups.includes(group)}
              onToggle={toggle}
            />
          ))}
        </div>
      </fieldset>
      {row.groups.length ? null : (
        <p className="text-xs text-muted-foreground">{t.noBlocking}</p>
      )}
    </li>
  );
}

export function ClientGroupsSection() {
  const t = useT().settings;
  const c = t.clients;
  const { config, save } = useSettings();
  const blocking = config.blocking ?? {};
  const available = [
    ...new Set([
      ...Object.keys(blocking.denylists ?? {}),
      ...Object.keys(blocking.allowlists ?? {}),
    ]),
  ];
  const { draft, update, dirty, reset } = useDraft(() => {
    const rows = Object.entries(blocking.clientGroupsBlock ?? {}).map(
      ([client, groups]): ClientRow => ({
        id: newId(),
        client,
        groups: groups ?? [],
      }),
    );
    return rows.some((row) => row.client === DEFAULT)
      ? rows
      : [{ id: newId(), client: DEFAULT, groups: [] }, ...rows];
  });
  const [name, setName] = useState("");

  const setRow = useCallback(
    (next: ClientRow) =>
      update(draft.map((row) => (row.id === next.id ? next : row))),
    [draft, update],
  );
  const removeRow = useCallback(
    (id: string) => update(draft.filter((row) => row.id !== id)),
    [draft, update],
  );
  const changeName = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setName(event.target.value),
    [],
  );
  const addRow = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const client = name.trim();
      if (!client || draft.some((row) => row.client === client)) {
        return;
      }
      update([...draft, { id: newId(), client, groups: [] }]);
      setName("");
    },
    [draft, name, update],
  );

  const names = draft.map((row) => row.client.trim());
  const problems = [
    names.some((entry) => !entry) ? t.problems.emptyRows : "",
    new Set(names).size === names.length ? "" : t.problems.duplicateNames,
  ].filter(Boolean);

  const submit = useCallback(async () => {
    await save({
      blocking: {
        ...blocking,
        clientGroupsBlock: Object.fromEntries(
          draft.map((row) => [row.client.trim(), row.groups]),
        ),
      },
    });
  }, [blocking, draft, save]);

  return (
    <div className="space-y-6">
      <SectionCard title={c.title} description={c.description}>
        {available.length ? null : (
          <p className="text-sm text-muted-foreground">{c.noGroups}</p>
        )}
        <ul className="space-y-3">
          {draft.map((row) => (
            <ClientEntry
              key={row.id}
              row={row}
              available={available}
              duplicate={
                names.filter((entry) => entry === row.client.trim()).length > 1
              }
              onChange={setRow}
              onRemove={removeRow}
            />
          ))}
        </ul>
        <form className="flex gap-2" onSubmit={addRow}>
          <Input
            value={name}
            onChange={changeName}
            placeholder="laptop* / 192.168.1.20 / 192.168.1.0/24"
            aria-label={c.client}
            className="font-mono"
          />
          <Button type="submit" variant="outline" disabled={!name.trim()}>
            <Plus />
            {c.add}
          </Button>
        </form>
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
