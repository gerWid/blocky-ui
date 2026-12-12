"use client";

import { FileText, Plus, Trash2 } from "lucide-react";
import type { ChangeEvent, FormEvent } from "react";
import { useCallback, useState } from "react";
import type { Item } from "~/components/settings/editors";
import {
  fromItems,
  newId,
  SaveBar,
  SectionCard,
  StringListEditor,
  toItems,
} from "~/components/settings/editors";
import { useDraft, useSettings } from "~/components/settings/use-blocky-config";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { useT } from "~/i18n/provider";

const remotePattern = /^https?:\/\//iu;

type Kind = "denylists" | "allowlists";

interface Group {
  id: string;
  name: string;
  items: Item[];
}

function toGroups(record: Record<string, string[] | null> | null | undefined) {
  return Object.entries(record ?? {}).map(
    ([name, sources]): Group => ({
      id: newId(),
      name,
      items: toItems(sources),
    }),
  );
}

function toRecord(groups: readonly Group[]) {
  return Object.fromEntries(
    groups.map((group) => [group.name, fromItems(group.items)]),
  );
}

function SourceBadge({ source }: { source: string }) {
  const t = useT().settings.lists;
  const { files, openFile } = useSettings();
  const open = useCallback(() => openFile(source), [openFile, source]);
  if (source.includes("\n")) {
    return <Badge variant="outline">{t.inline}</Badge>;
  }
  if (remotePattern.test(source)) {
    return <Badge variant="outline">{t.download}</Badge>;
  }
  const editable = files.some((file) => file.path === source && file.editable);
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Badge variant="outline">{t.localFile}</Badge>
      {editable ? (
        <Button variant="link" size="sm" className="h-auto p-0" onClick={open}>
          <FileText />
          {t.editFile}
        </Button>
      ) : null}
    </span>
  );
}

function describeSource(source: string) {
  return <SourceBadge source={source} />;
}

function ListGroup({
  group,
  onChange,
  onRemove,
}: {
  group: Group;
  onChange: (group: Group) => void;
  onRemove: (id: string) => void;
}) {
  const t = useT().settings.lists;
  const setItems = useCallback(
    (items: Item[]) => onChange({ ...group, items }),
    [group, onChange],
  );
  const remove = useCallback(() => onRemove(group.id), [group.id, onRemove]);
  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-mono text-sm font-medium">{group.name}</h3>
        <Button variant="ghost" size="sm" onClick={remove}>
          <Trash2 />
          {t.removeGroup}
        </Button>
      </div>
      <StringListEditor
        items={group.items}
        onChange={setItems}
        placeholder={t.sourcePlaceholder}
        addLabel={t.addSource}
        describe={describeSource}
      />
    </div>
  );
}

function GroupList({
  kind,
  groups,
  onChange,
}: {
  kind: Kind;
  groups: Group[];
  onChange: (kind: Kind, groups: Group[]) => void;
}) {
  const t = useT().settings.lists;
  const [name, setName] = useState("");
  const setGroup = useCallback(
    (next: Group) =>
      onChange(
        kind,
        groups.map((group) => (group.id === next.id ? next : group)),
      ),
    [groups, kind, onChange],
  );
  const removeGroup = useCallback(
    (id: string) =>
      onChange(
        kind,
        groups.filter((group) => group.id !== id),
      ),
    [groups, kind, onChange],
  );
  const changeName = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setName(event.target.value),
    [],
  );
  const addGroup = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmed = name.trim();
      if (!trimmed || groups.some((group) => group.name === trimmed)) {
        return;
      }
      onChange(kind, [...groups, { id: newId(), name: trimmed, items: [] }]);
      setName("");
    },
    [groups, kind, name, onChange],
  );
  return (
    <SectionCard
      title={kind === "denylists" ? t.denyTitle : t.allowTitle}
      description={
        kind === "denylists" ? t.denyDescription : t.allowDescription
      }
    >
      {groups.map((group) => (
        <ListGroup
          key={group.id}
          group={group}
          onChange={setGroup}
          onRemove={removeGroup}
        />
      ))}
      <form className="flex gap-2" onSubmit={addGroup}>
        <Input
          value={name}
          onChange={changeName}
          placeholder={t.groupPlaceholder}
          aria-label={t.groupName}
          className="font-mono"
        />
        <Button type="submit" variant="outline" disabled={!name.trim()}>
          <Plus />
          {t.addGroup}
        </Button>
      </form>
    </SectionCard>
  );
}

export function ListsSection() {
  const t = useT().settings;
  const { config, save } = useSettings();
  const blocking = config.blocking ?? {};
  const { draft, update, dirty, reset } = useDraft(() => ({
    denylists: toGroups(blocking.denylists),
    allowlists: toGroups(blocking.allowlists),
  }));
  const setGroups = useCallback(
    (kind: Kind, groups: Group[]) => update({ ...draft, [kind]: groups }),
    [draft, update],
  );

  const all = [...draft.denylists, ...draft.allowlists];
  const problems = all.some((group) =>
    group.items.some((item) => !item.value.trim()),
  )
    ? [t.problems.emptyRows]
    : [];

  const submit = useCallback(async () => {
    const names = new Set(
      [...draft.denylists, ...draft.allowlists].map((group) => group.name),
    );
    // Clients must not refer to groups that no longer exist.
    const clientGroupsBlock = blocking.clientGroupsBlock
      ? Object.fromEntries(
          Object.entries(blocking.clientGroupsBlock).map(([client, groups]) => [
            client,
            (groups ?? []).filter((group) => names.has(group)),
          ]),
        )
      : undefined;
    await save({
      blocking: {
        ...blocking,
        denylists: toRecord(draft.denylists),
        ...(draft.allowlists.length || blocking.allowlists
          ? { allowlists: toRecord(draft.allowlists) }
          : {}),
        ...(clientGroupsBlock ? { clientGroupsBlock } : {}),
      },
    });
  }, [blocking, draft, save]);

  return (
    <div className="space-y-6">
      <GroupList
        kind="denylists"
        groups={draft.denylists}
        onChange={setGroups}
      />
      <GroupList
        kind="allowlists"
        groups={draft.allowlists}
        onChange={setGroups}
      />
      <SaveBar
        dirty={dirty}
        problems={problems}
        onSave={submit}
        onReset={reset}
      />
    </div>
  );
}
