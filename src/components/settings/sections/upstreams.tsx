"use client";

import { Plus, Trash2 } from "lucide-react";
import type { ChangeEvent, FormEvent } from "react";
import { useCallback, useState } from "react";
import type { Item } from "~/components/settings/editors";
import {
  DurationField,
  fromItems,
  newId,
  SaveBar,
  SectionCard,
  SelectField,
  StringListEditor,
  TextField,
  toItems,
} from "~/components/settings/editors";
import {
  compact,
  useDraft,
  useSettings,
} from "~/components/settings/use-blocky-config";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { useT } from "~/i18n/provider";
import { durationText, durationValue, isDurationInput } from "~/lib/duration";

const DEFAULT = "default";
const whitespacePattern = /\s/u;

interface Group {
  id: string;
  name: string;
  items: Item[];
}

function isResolver(value: string) {
  return !whitespacePattern.test(value);
}

function ResolverGroup({
  group,
  onChange,
  onRemove,
}: {
  group: Group;
  onChange: (group: Group) => void;
  onRemove: (id: string) => void;
}) {
  const t = useT().settings;
  const u = t.upstreams;
  const setItems = useCallback(
    (items: Item[]) => onChange({ ...group, items }),
    [group, onChange],
  );
  const remove = useCallback(() => onRemove(group.id), [group.id, onRemove]);
  const isDefault = group.name === DEFAULT;
  return (
    <SectionCard
      title={isDefault ? u.defaultGroup : u.clientGroup(group.name)}
      description={isDefault ? u.defaultGroupDescription : undefined}
      actions={
        isDefault ? undefined : (
          <Button variant="ghost" size="sm" onClick={remove}>
            <Trash2 />
            {u.removeGroup}
          </Button>
        )
      }
    >
      <StringListEditor
        items={group.items}
        onChange={setItems}
        placeholder="https://dns.quad9.net/dns-query"
        addLabel={u.addResolver}
        validate={isResolver}
      />
    </SectionCard>
  );
}

export function UpstreamsSection() {
  const t = useT().settings;
  const u = t.upstreams;
  const { config, save } = useSettings();
  const upstreams = config.upstreams ?? {};
  const { draft, update, dirty, reset } = useDraft(() => ({
    groups: Object.entries(upstreams.groups ?? { [DEFAULT]: [] }).map(
      ([name, resolvers]): Group => ({
        id: newId(),
        name,
        items: toItems(resolvers),
      }),
    ),
    strategy: upstreams.strategy ?? DEFAULT,
    initStrategy: upstreams.init?.strategy ?? DEFAULT,
    timeout: durationText(upstreams.timeout),
    userAgent: upstreams.userAgent ?? "",
  }));
  const [newGroup, setNewGroup] = useState("");

  const setGroup = useCallback(
    (next: Group) =>
      update({
        ...draft,
        groups: draft.groups.map((group) =>
          group.id === next.id ? next : group,
        ),
      }),
    [draft, update],
  );
  const removeGroup = useCallback(
    (id: string) =>
      update({
        ...draft,
        groups: draft.groups.filter((group) => group.id !== id),
      }),
    [draft, update],
  );
  const changeNewGroup = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setNewGroup(event.target.value),
    [],
  );
  const addGroup = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const name = newGroup.trim();
      if (!name || draft.groups.some((group) => group.name === name)) {
        return;
      }
      update({
        ...draft,
        groups: [...draft.groups, { id: newId(), name, items: [] }],
      });
      setNewGroup("");
    },
    [draft, newGroup, update],
  );
  const setField = useCallback(
    (key: "strategy" | "initStrategy" | "timeout" | "userAgent") =>
      (value: string) =>
        update({ ...draft, [key]: value }),
    [draft, update],
  );

  const defaultGroup = draft.groups.find((group) => group.name === DEFAULT);
  const problems = [
    fromItems(defaultGroup?.items ?? []).length ? "" : u.problems.noDefault,
    draft.groups.some((group) =>
      group.items.some(
        (item) => !(item.value.trim() && isResolver(item.value.trim())),
      ),
    )
      ? u.problems.invalidResolver
      : "",
    draft.timeout.trim() && !isDurationInput(draft.timeout)
      ? t.invalidDuration
      : "",
  ].filter(Boolean);

  const submit = useCallback(async () => {
    const optional = (value: string) => (value === DEFAULT ? undefined : value);
    const initStrategy = optional(draft.initStrategy);
    await save({
      upstreams: compact({
        ...upstreams,
        groups: Object.fromEntries(
          draft.groups.map((group) => [group.name, fromItems(group.items)]),
        ),
        strategy: optional(draft.strategy),
        init:
          initStrategy || upstreams.init
            ? compact({ ...upstreams.init, strategy: initStrategy })
            : undefined,
        timeout: durationValue(draft.timeout),
        userAgent: draft.userAgent.trim() || undefined,
      }),
    });
  }, [draft, save, upstreams]);

  return (
    <div className="space-y-6">
      {draft.groups.map((group) => (
        <ResolverGroup
          key={group.id}
          group={group}
          onChange={setGroup}
          onRemove={removeGroup}
        />
      ))}
      <SectionCard title={u.addGroupTitle} description={u.addGroupDescription}>
        <form className="flex gap-2" onSubmit={addGroup}>
          <Input
            value={newGroup}
            onChange={changeNewGroup}
            placeholder="laptop* / 192.168.1.0/24"
            aria-label={u.groupName}
            className="font-mono"
          />
          <Button type="submit" variant="outline" disabled={!newGroup.trim()}>
            <Plus />
            {u.addGroup}
          </Button>
        </form>
      </SectionCard>
      <SectionCard title={u.optionsTitle}>
        <SelectField
          id="upstream-strategy"
          label={u.strategy}
          description={u.strategyDescription}
          value={draft.strategy}
          onChange={setField("strategy")}
          options={[
            { value: DEFAULT, label: u.strategies.default },
            { value: "parallel_best", label: u.strategies.parallel_best },
            { value: "strict", label: u.strategies.strict },
            { value: "random", label: u.strategies.random },
          ]}
        />
        <DurationField
          id="upstream-timeout"
          label={u.timeout}
          description={u.timeoutDescription}
          value={draft.timeout}
          onChange={setField("timeout")}
        />
        <SelectField
          id="upstream-init"
          label={u.initStrategy}
          description={u.initStrategyDescription}
          value={draft.initStrategy}
          onChange={setField("initStrategy")}
          options={[
            { value: DEFAULT, label: t.startStrategies.default },
            { value: "blocking", label: t.startStrategies.blocking },
            { value: "failOnError", label: t.startStrategies.failOnError },
            { value: "fast", label: t.startStrategies.fast },
          ]}
        />
        <TextField
          id="upstream-user-agent"
          label={u.userAgent}
          description={u.userAgentDescription}
          value={draft.userAgent}
          onChange={setField("userAgent")}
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
