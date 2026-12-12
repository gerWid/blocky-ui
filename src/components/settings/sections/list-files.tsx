"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, ListChecks, Plus, Search, Trash2 } from "lucide-react";
import type { ChangeEvent, FormEvent } from "react";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { SaveBar, SectionCard } from "~/components/settings/editors";
import type { ListEntry } from "~/components/settings/list-file";
import {
  addEntry,
  isEntry,
  joinLines,
  listEntries,
  removeLine,
  setEnabled,
  splitLines,
} from "~/components/settings/list-file";
import {
  notifyConfigError,
  useSettings,
} from "~/components/settings/use-blocky-config";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Skeleton } from "~/components/ui/skeleton";
import { Switch } from "~/components/ui/switch";
import { Textarea } from "~/components/ui/textarea";
import { useT } from "~/i18n/provider";
import { useTRPC } from "~/trpc/react";

const VISIBLE_ENTRIES = 300;

function EntryRow({
  entry,
  onToggle,
  onRemove,
}: {
  entry: ListEntry;
  onToggle: (entry: ListEntry, enabled: boolean) => void;
  onRemove: (entry: ListEntry) => void;
}) {
  const t = useT().settings.files;
  const toggle = useCallback(
    (enabled: boolean) => onToggle(entry, enabled),
    [entry, onToggle],
  );
  const remove = useCallback(() => onRemove(entry), [entry, onRemove]);
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <Switch
        checked={entry.enabled}
        onCheckedChange={toggle}
        aria-label={t.enabled(entry.value)}
      />
      <span
        className={
          entry.enabled
            ? "min-w-0 flex-1 font-mono text-sm break-all"
            : "min-w-0 flex-1 font-mono text-sm break-all text-muted-foreground line-through"
        }
      >
        {entry.value}
      </span>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t.removeEntry(entry.value)}
        onClick={remove}
      >
        <Trash2 />
      </Button>
    </li>
  );
}

function FileEditor({
  path,
  initial,
  hash,
  exists,
}: {
  path: string;
  initial: string;
  hash: string;
  exists: boolean;
}) {
  const t = useT();
  const f = t.settings.files;
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { serverId, setDirty } = useSettings();
  const write = useMutation(
    trpc.blockyConfig.writeFile.mutationOptions({
      onSettled: () =>
        queryClient.invalidateQueries(
          trpc.blockyConfig.readFile.queryFilter({ serverId, path }),
        ),
    }),
  );
  const { mutateAsync } = write;
  const [lines, setLines] = useState<readonly string[]>(() =>
    splitLines(initial),
  );
  const [text, setText] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const content = text ?? joinLines(lines);
  const dirty = content !== initial;

  const changeLines = useCallback(
    (next: readonly string[]) => {
      setLines(next);
      setDirty(true);
    },
    [setDirty],
  );
  const toggle = useCallback(
    (entry: ListEntry, enabled: boolean) =>
      changeLines(setEnabled(lines, entry, enabled)),
    [changeLines, lines],
  );
  const remove = useCallback(
    (entry: ListEntry) => changeLines(removeLine(lines, entry.line)),
    [changeLines, lines],
  );
  const changeDraft = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setDraft(event.target.value),
    [],
  );
  const add = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const value = draft.trim();
      if (!isEntry(value)) {
        return;
      }
      changeLines(addEntry(lines, value));
      setDraft("");
    },
    [changeLines, draft, lines],
  );
  const changeSearch = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setSearch(event.target.value),
    [],
  );
  const changeText = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>) => {
      setText(event.target.value);
      setDirty(true);
    },
    [setDirty],
  );
  const toggleMode = useCallback(() => {
    if (text === null) {
      setText(joinLines(lines));
    } else {
      setLines(splitLines(text));
      setText(null);
    }
  }, [lines, text]);
  const reset = useCallback(() => {
    setLines(splitLines(initial));
    setText(null);
    setDirty(false);
  }, [initial, setDirty]);
  const save = useCallback(async () => {
    try {
      const result = await mutateAsync({
        serverId,
        path,
        content,
        hash,
      });
      if (result.refreshed) {
        toast.success(f.savedRefreshed);
      } else {
        toast.warning(f.savedNotRefreshed, {
          description: result.refreshError,
          duration: 15_000,
        });
      }
      setDirty(false);
    } catch (error) {
      notifyConfigError(error, t);
    }
  }, [content, f, hash, mutateAsync, path, serverId, setDirty, t]);

  const entries = listEntries(lines);
  const query = search.trim().toLowerCase();
  const matches = query
    ? entries.filter((entry) => entry.value.toLowerCase().includes(query))
    : entries;
  const active = entries.filter((entry) => entry.enabled).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {f.counts(active, entries.length - active)}
          {exists ? null : ` · ${f.newFile}`}
        </p>
        <Button variant="outline" size="sm" onClick={toggleMode}>
          {text === null ? <FileText /> : <ListChecks />}
          {text === null ? f.textMode : f.listMode}
        </Button>
      </div>
      {text === null ? (
        <>
          <form className="flex gap-2" onSubmit={add}>
            <Input
              value={draft}
              onChange={changeDraft}
              placeholder={f.addPlaceholder}
              aria-label={f.addEntry}
              className="font-mono"
            />
            <Button
              type="submit"
              variant="outline"
              disabled={!isEntry(draft.trim())}
            >
              <Plus />
              {f.addEntry}
            </Button>
          </form>
          {entries.length > 10 ? (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={changeSearch}
                placeholder={f.search}
                aria-label={f.search}
                className="pl-8"
              />
            </div>
          ) : null}
          {matches.length ? (
            <ul className="divide-y rounded-md border">
              {matches.slice(0, VISIBLE_ENTRIES).map((entry) => (
                <EntryRow
                  key={`${entry.line}:${entry.value}`}
                  entry={entry}
                  onToggle={toggle}
                  onRemove={remove}
                />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t.settings.empty}</p>
          )}
          {matches.length > VISIBLE_ENTRIES ? (
            <p className="text-xs text-muted-foreground">
              {f.more(matches.length - VISIBLE_ENTRIES)}
            </p>
          ) : null}
        </>
      ) : (
        <Textarea
          value={text}
          onChange={changeText}
          aria-label={path}
          className="max-h-[60vh] min-h-64 font-mono text-xs"
          spellCheck={false}
        />
      )}
      <SaveBar dirty={dirty} problems={[]} onSave={save} onReset={reset} />
    </div>
  );
}

function FileLoader({ path }: { path: string }) {
  const trpc = useTRPC();
  const t = useT();
  const { serverId } = useSettings();
  const file = useQuery(
    trpc.blockyConfig.readFile.queryOptions(
      { serverId, path },
      { refetchOnWindowFocus: false, retry: false },
    ),
  );
  // biome-ignore lint/suspicious/noUnnecessaryConditions: Biome resolves useQuery to its initialData overload. https://github.com/biomejs/biome/issues/12345
  if (file.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (!file.data) {
    return (
      <p className="text-sm text-destructive">
        {file.error?.message ?? t.settings.loadFailed}
      </p>
    );
  }
  return (
    <FileEditor
      key={file.data.hash}
      path={path}
      initial={file.data.content}
      hash={file.data.hash}
      exists={file.data.exists}
    />
  );
}

export function ListFilesSection({
  selected,
  onSelect,
}: {
  selected: string | undefined;
  onSelect: (path: string) => void;
}) {
  const t = useT().settings;
  const f = t.files;
  const { files } = useSettings();
  const editable = files.filter((file) => file.editable);
  const locked = files.filter((file) => !file.editable);
  const current =
    editable.find((file) => file.path === selected) ?? editable[0];

  return (
    <div className="space-y-6">
      <SectionCard
        title={f.title}
        description={f.description}
        actions={
          editable.length > 1 && current ? (
            <Select value={current.path} onValueChange={onSelect}>
              <SelectTrigger aria-label={f.choose} className="w-full sm:w-80">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {editable.map((file) => (
                  <SelectItem key={file.path} value={file.path}>
                    {file.path}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : undefined
        }
      >
        {current ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm break-all">
                {current.path}
              </span>
              {current.kinds.map((kind) => (
                <Badge key={kind} variant="outline">
                  {f.kinds[kind]}
                </Badge>
              ))}
              {current.groups.map((group) => (
                <Badge key={group} variant="secondary">
                  {group}
                </Badge>
              ))}
            </div>
            <FileLoader key={current.path} path={current.path} />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{f.none}</p>
        )}
      </SectionCard>
      {locked.length ? (
        <SectionCard title={f.lockedTitle} description={f.lockedDescription}>
          <ul className="space-y-1">
            {locked.map((file) => (
              <li key={file.path} className="font-mono text-sm break-all">
                {file.path}
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
    </div>
  );
}
