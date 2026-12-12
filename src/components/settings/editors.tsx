"use client";

import { Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { useCallback, useState } from "react";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import { Textarea } from "~/components/ui/textarea";
import { useT } from "~/i18n/provider";
import { isDurationInput } from "~/lib/duration";
import { cn } from "~/lib/utils";

export interface Item {
  id: string;
  value: string;
}

export function newId() {
  return crypto.randomUUID();
}

export function toItems(values: readonly string[] | null | undefined) {
  return (values ?? []).map((value) => ({ id: newId(), value }));
}

export function fromItems(items: readonly Item[]) {
  return items.map((item) => item.value.trim()).filter(Boolean);
}

export function SectionCard({
  title,
  description,
  actions,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <CardTitle>{title}</CardTitle>
            {description ? (
              <CardDescription>{description}</CardDescription>
            ) : null}
          </div>
          {actions}
        </div>
      </CardHeader>
      <CardContent className="space-y-5">{children}</CardContent>
    </Card>
  );
}

function SettingField({
  id,
  label,
  description,
  error,
  children,
}: {
  id: string;
  label: string;
  description?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      {description ? (
        <p className="text-xs text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}

export function TextField({
  id,
  label,
  description,
  value,
  placeholder,
  error,
  onChange,
}: {
  id: string;
  label: string;
  description?: ReactNode;
  value: string;
  placeholder?: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const change = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value),
    [onChange],
  );
  return (
    <SettingField id={id} label={label} description={description} error={error}>
      <Input
        id={id}
        value={value}
        placeholder={placeholder}
        onChange={change}
        aria-invalid={Boolean(error) || undefined}
      />
    </SettingField>
  );
}

/** Text field for Go durations; empty means Blocky's default. */
export function DurationField(
  props: Omit<Parameters<typeof TextField>[0], "error">,
) {
  const t = useT().settings;
  const invalid = props.value.trim() !== "" && !isDurationInput(props.value);
  return (
    <TextField
      {...props}
      error={invalid ? t.invalidDuration : undefined}
      placeholder={props.placeholder ?? t.defaultPlaceholder}
    />
  );
}

export function SelectField({
  id,
  label,
  description,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  description?: ReactNode;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <SettingField id={id} label={label} description={description}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full sm:w-auto sm:min-w-80">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </SettingField>
  );
}

export function SwitchField({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="space-y-1">
        <Label htmlFor={id}>{label}</Label>
        {description ? (
          <p className="text-xs text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function ListRow({
  item,
  placeholder,
  removeLabel,
  invalid,
  badge,
  onChange,
  onRemove,
}: {
  item: Item;
  placeholder?: string;
  removeLabel: string;
  invalid: boolean;
  badge?: ReactNode;
  onChange: (item: Item) => void;
  onRemove: (id: string) => void;
}) {
  const multiline = item.value.includes("\n");
  const change = useCallback(
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange({ ...item, value: event.target.value }),
    [item, onChange],
  );
  const remove = useCallback(() => onRemove(item.id), [item.id, onRemove]);
  return (
    <li className="flex items-start gap-2">
      <div className="min-w-0 flex-1 space-y-1">
        {multiline ? (
          <Textarea
            value={item.value}
            onChange={change}
            className="max-h-64 font-mono text-xs"
            aria-invalid={invalid || undefined}
          />
        ) : (
          <Input
            value={item.value}
            placeholder={placeholder}
            onChange={change}
            className="font-mono"
            aria-invalid={invalid || undefined}
          />
        )}
        {badge}
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label={removeLabel}
        onClick={remove}
      >
        <Trash2 />
      </Button>
    </li>
  );
}

/** Editable list of strings, such as resolvers or list sources. */
export function StringListEditor({
  items,
  onChange,
  placeholder,
  addLabel,
  validate,
  describe,
}: {
  items: Item[];
  onChange: (items: Item[]) => void;
  placeholder?: string;
  addLabel: string;
  validate?: (value: string) => boolean;
  describe?: (value: string) => ReactNode;
}) {
  const t = useT().settings;
  const [draft, setDraft] = useState("");
  const update = useCallback(
    (next: Item) =>
      onChange(items.map((item) => (item.id === next.id ? next : item))),
    [items, onChange],
  );
  const remove = useCallback(
    (id: string) => onChange(items.filter((item) => item.id !== id)),
    [items, onChange],
  );
  const changeDraft = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setDraft(event.target.value),
    [],
  );
  const add = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const value = draft.trim();
      if (!value) {
        return;
      }
      onChange([...items, { id: newId(), value }]);
      setDraft("");
    },
    [draft, items, onChange],
  );
  return (
    <div className="space-y-2">
      {items.length ? (
        <ul className="space-y-2">
          {items.map((item) => (
            <ListRow
              key={item.id}
              item={item}
              placeholder={placeholder}
              removeLabel={t.remove}
              invalid={
                !item.value.trim() ||
                (validate ? !validate(item.value.trim()) : false)
              }
              badge={describe?.(item.value)}
              onChange={update}
              onRemove={remove}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t.empty}</p>
      )}
      <form className="flex gap-2" onSubmit={add}>
        <Input
          value={draft}
          placeholder={placeholder}
          onChange={changeDraft}
          className="font-mono"
          aria-label={addLabel}
        />
        <Button type="submit" variant="outline" disabled={!draft.trim()}>
          <Plus />
          {addLabel}
        </Button>
      </form>
    </div>
  );
}

export interface KeyValueRow {
  id: string;
  key: string;
  value: string;
}

export function toRows(record: Record<string, unknown> | null | undefined) {
  return Object.entries(record ?? {}).flatMap(([key, value]) =>
    typeof value === "string" || typeof value === "number"
      ? [{ id: newId(), key, value: String(value) }]
      : [],
  );
}

/** Problems that keep a key/value table from being saved. */
export function rowProblems(rows: readonly KeyValueRow[]) {
  const keys = rows.map((row) => row.key.trim());
  return {
    empty: rows.some((row) => !(row.key.trim() && row.value.trim())),
    duplicate: new Set(keys).size !== keys.length,
  };
}

export function fromRows(rows: readonly KeyValueRow[]) {
  return Object.fromEntries(
    rows.map((row) => [row.key.trim(), row.value.trim()]),
  );
}

function KeyValueLine({
  row,
  keyPlaceholder,
  valuePlaceholder,
  keyLabel,
  valueLabel,
  duplicate,
  onChange,
  onRemove,
}: {
  row: KeyValueRow;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  keyLabel: string;
  valueLabel: string;
  duplicate: boolean;
  onChange: (row: KeyValueRow) => void;
  onRemove: (id: string) => void;
}) {
  const t = useT().settings;
  const changeKey = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onChange({ ...row, key: event.target.value }),
    [row, onChange],
  );
  const changeValue = useCallback(
    (event: ChangeEvent<HTMLInputElement>) =>
      onChange({ ...row, value: event.target.value }),
    [row, onChange],
  );
  const remove = useCallback(() => onRemove(row.id), [row.id, onRemove]);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
      <Input
        value={row.key}
        placeholder={keyPlaceholder}
        aria-label={keyLabel}
        onChange={changeKey}
        className="font-mono"
        aria-invalid={duplicate || !row.key.trim() || undefined}
      />
      <Input
        value={row.value}
        placeholder={valuePlaceholder}
        aria-label={valueLabel}
        onChange={changeValue}
        className="order-3 col-span-2 font-mono sm:order-none sm:col-span-1"
        aria-invalid={!row.value.trim() || undefined}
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

/** Table of name → value pairs, such as DNS records or rewrites. */
export function KeyValueEditor({
  rows,
  onChange,
  keyLabel,
  valueLabel,
  keyPlaceholder,
  valuePlaceholder,
  addLabel,
}: {
  rows: KeyValueRow[];
  onChange: (rows: KeyValueRow[]) => void;
  keyLabel: string;
  valueLabel: string;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  addLabel: string;
}) {
  const t = useT().settings;
  const update = useCallback(
    (next: KeyValueRow) =>
      onChange(rows.map((row) => (row.id === next.id ? next : row))),
    [rows, onChange],
  );
  const remove = useCallback(
    (id: string) => onChange(rows.filter((row) => row.id !== id)),
    [rows, onChange],
  );
  const add = useCallback(
    () => onChange([...rows, { id: newId(), key: "", value: "" }]),
    [rows, onChange],
  );
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = row.key.trim();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return (
    <div className="space-y-2">
      {rows.length ? (
        <>
          <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.25rem] gap-2 text-xs text-muted-foreground sm:grid">
            <span>{keyLabel}</span>
            <span>{valueLabel}</span>
          </div>
          <ul className="space-y-3 sm:space-y-2">
            {rows.map((row) => (
              <KeyValueLine
                key={row.id}
                row={row}
                keyLabel={keyLabel}
                valueLabel={valueLabel}
                keyPlaceholder={keyPlaceholder}
                valuePlaceholder={valuePlaceholder}
                duplicate={(counts.get(row.key.trim()) ?? 0) > 1}
                onChange={update}
                onRemove={remove}
              />
            ))}
          </ul>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t.empty}</p>
      )}
      <Button variant="outline" onClick={add}>
        <Plus />
        {addLabel}
      </Button>
    </div>
  );
}

/** Save and reset buttons shown below each settings section. */
export function SaveBar({
  dirty,
  problems,
  onSave,
  onReset,
}: {
  dirty: boolean;
  problems: string[];
  onSave: () => void;
  onReset: () => void;
}) {
  const t = useT().settings;
  return (
    <div
      className={cn(
        "sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card/95 px-4 py-3 shadow-lg backdrop-blur",
        !(dirty || problems.length) && "hidden",
      )}
    >
      <div className="min-w-0 text-sm">
        {problems.length ? (
          <ul className="space-y-0.5 text-destructive">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        ) : (
          <span className="text-muted-foreground">{t.unsaved}</span>
        )}
      </div>
      <div className="flex gap-2">
        <Button variant="ghost" onClick={onReset}>
          <RotateCcw />
          {t.reset}
        </Button>
        <Button onClick={onSave} disabled={problems.length > 0}>
          <Save />
          {t.save}
        </Button>
      </div>
    </div>
  );
}
