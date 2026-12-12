"use client";

import type { ChangeEvent } from "react";
import { useCallback } from "react";
import {
  DurationField,
  SaveBar,
  SectionCard,
  SelectField,
  SwitchField,
  TextField,
} from "~/components/settings/editors";
import { useDraft, useSettings } from "~/components/settings/use-blocky-config";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useT } from "~/i18n/provider";
import { durationValue, isDurationInput } from "~/lib/duration";

const DEFAULT_OPTION = "default";

const listSeparator = /[,\n]/u;
const integerPattern = /^-?\d+$/u;

interface FieldBase {
  path: readonly [string, ...string[]];
  label: string;
  description?: string;
  placeholder?: string;
}

export type FieldSpec =
  | (FieldBase & {
      type: "text" | "duration" | "number" | "list" | "ports" | "secret";
    })
  | (FieldBase & { type: "boolean"; defaultValue: boolean })
  | (FieldBase & {
      type: "select";
      options: readonly { value: string; label: string }[];
    });

export interface FieldGroup {
  title: string;
  description?: string;
  fields: FieldSpec[];
}

type DraftValue = string | boolean;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function getIn(value: unknown, path: readonly string[]) {
  let node = value;
  for (const key of path) {
    if (!isRecord(node)) {
      return;
    }
    node = node[key];
  }
  return node;
}

/** Sets or removes a nested value, creating parents and dropping empty ones. */
function setIn(
  target: Record<string, unknown>,
  path: readonly string[],
  value: unknown,
) {
  const [key, ...rest] = path;
  if (key === undefined) {
    return;
  }
  if (!rest.length) {
    if (value === undefined) {
      delete target[key];
    } else {
      target[key] = value;
    }
    return;
  }
  const child = isRecord(target[key]) ? { ...target[key] } : {};
  setIn(child, rest, value);
  if (Object.keys(child).length) {
    target[key] = child;
  } else {
    delete target[key];
  }
}

function joinList(value: unknown) {
  if (Array.isArray(value)) {
    return value.map(String).join(", ");
  }
  return value === null || value === undefined ? "" : String(value);
}

function toDraft(spec: FieldSpec, config: unknown): DraftValue {
  const value = getIn(config, spec.path);
  switch (spec.type) {
    case "boolean":
      return typeof value === "boolean" ? value : spec.defaultValue;
    case "select":
      return value === null || value === undefined
        ? DEFAULT_OPTION
        : String(value);
    case "secret":
      return "";
    default:
      return joinList(value);
  }
}

function splitList(value: string) {
  return value
    .split(listSeparator)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function fromDraft(spec: FieldSpec, value: DraftValue): unknown {
  if (typeof value === "boolean") {
    return value;
  }
  const trimmed = value.trim();
  switch (spec.type) {
    case "select":
      return value === DEFAULT_OPTION ? undefined : value;
    case "duration":
      return durationValue(value);
    case "number":
      return trimmed ? Number(trimmed) : undefined;
    case "list": {
      const items = splitList(value);
      return items.length ? items : undefined;
    }
    case "ports": {
      const items = splitList(value).map((item) =>
        integerPattern.test(item) ? Number(item) : item,
      );
      return items.length > 1 ? items : items[0];
    }
    default:
      return trimmed || undefined;
  }
}

function fieldProblem(
  spec: FieldSpec,
  value: DraftValue,
  t: ReturnType<typeof useT>["settings"],
) {
  if (typeof value !== "string" || !value.trim()) {
    return;
  }
  if (spec.type === "duration" && !isDurationInput(value)) {
    return t.invalidDuration;
  }
  if (spec.type === "number" && !integerPattern.test(value.trim())) {
    return t.invalidNumber;
  }
}

function fieldKey(spec: FieldSpec) {
  return spec.path.join(".");
}

function fieldId(spec: FieldSpec) {
  return `field-${spec.path.join("-")}`;
}

function SecretField({
  spec,
  value,
  onChange,
}: {
  spec: FieldSpec;
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useT().settings;
  const change = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value),
    [onChange],
  );
  const id = fieldId(spec);
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{spec.label}</Label>
      <Input
        id={id}
        type="password"
        autoComplete="off"
        value={value}
        onChange={change}
        placeholder={t.secretUnchanged}
      />
      <p className="text-xs text-muted-foreground">
        {spec.description ? `${spec.description} ` : ""}
        {t.secretHint}
      </p>
    </div>
  );
}

function Field({
  spec,
  value,
  onChange,
}: {
  spec: FieldSpec;
  value: DraftValue;
  onChange: (spec: FieldSpec, value: DraftValue) => void;
}) {
  const t = useT().settings;
  const change = useCallback(
    (next: DraftValue) => onChange(spec, next),
    [onChange, spec],
  );
  const id = fieldId(spec);
  if (spec.type === "boolean") {
    return (
      <SwitchField
        id={id}
        label={spec.label}
        description={spec.description}
        checked={value === true}
        onChange={change}
      />
    );
  }
  const text = typeof value === "string" ? value : "";
  if (spec.type === "select") {
    return (
      <SelectField
        id={id}
        label={spec.label}
        description={spec.description}
        value={text}
        options={[
          { value: DEFAULT_OPTION, label: t.defaultOption },
          ...spec.options,
        ]}
        onChange={change}
      />
    );
  }
  if (spec.type === "secret") {
    return <SecretField spec={spec} value={text} onChange={change} />;
  }
  if (spec.type === "duration") {
    return (
      <DurationField
        id={id}
        label={spec.label}
        description={spec.description}
        value={text}
        placeholder={spec.placeholder}
        onChange={change}
      />
    );
  }
  return (
    <TextField
      id={id}
      label={spec.label}
      description={spec.description}
      value={text}
      placeholder={spec.placeholder ?? t.defaultPlaceholder}
      error={fieldProblem(spec, text, t)}
      onChange={change}
    />
  );
}

/**
 * Settings form built from field descriptions. Only fields the user changed
 * are written, so untouched settings keep their exact form in the file.
 */
export function FormSection({ groups }: { groups: FieldGroup[] }) {
  const t = useT().settings;
  const { config, save } = useSettings();
  const fields = groups.flatMap((group) => group.fields);
  const { draft, initial, update, dirty, reset } = useDraft(
    (): Record<string, DraftValue> =>
      Object.fromEntries(
        fields.map((spec) => [fieldKey(spec), toDraft(spec, config)]),
      ),
  );

  const change = useCallback(
    (spec: FieldSpec, value: DraftValue) =>
      update({ ...draft, [spec.path.join(".")]: value }),
    [draft, update],
  );

  const problems = [
    ...new Set(
      fields.flatMap(
        (spec) => fieldProblem(spec, draft[fieldKey(spec)] ?? "", t) ?? [],
      ),
    ),
  ];

  const submit = useCallback(async () => {
    const next: Record<string, unknown> = {};
    for (const spec of fields) {
      const id = fieldKey(spec);
      const value = draft[id];
      if (value === undefined || value === initial[id]) {
        continue;
      }
      const [top, ...rest] = spec.path;
      if (!rest.length) {
        next[top] = fromDraft(spec, value);
        continue;
      }
      const base = Object.hasOwn(next, top) ? next[top] : getIn(config, [top]);
      const section = isRecord(base) ? { ...base } : {};
      setIn(section, rest, fromDraft(spec, value));
      next[top] = Object.keys(section).length ? section : undefined;
    }
    await save(next);
  }, [config, draft, fields, initial, save]);

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <SectionCard
          key={group.title}
          title={group.title}
          description={group.description}
        >
          {group.fields.map((spec) => (
            <Field
              key={fieldKey(spec)}
              spec={spec}
              value={draft[fieldKey(spec)] ?? ""}
              onChange={change}
            />
          ))}
        </SectionCard>
      ))}
      <SaveBar
        dirty={dirty}
        problems={problems}
        onSave={submit}
        onReset={reset}
      />
    </div>
  );
}
