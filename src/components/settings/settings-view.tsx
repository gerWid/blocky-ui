"use client";

import type { LucideIcon } from "lucide-react";
import {
  Cable,
  Code,
  Contact,
  Database,
  FileText,
  Filter,
  Globe,
  History,
  Info,
  ListFilter,
  LoaderCircle,
  Network,
  Rocket,
  ScrollText,
  Settings2,
  ShieldBan,
  Split,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import { Fragment, useCallback, useMemo, useState } from "react";
import { BackupsSection } from "~/components/settings/sections/backups";
import { ClientGroupsSection } from "~/components/settings/sections/client-groups";
import { CustomDnsSection } from "~/components/settings/sections/custom-dns";
import {
  BlockingOptionsSection,
  CachingSection,
  FilteringSection,
  NetworkSection,
  QueryLogSection,
  SystemSection,
} from "~/components/settings/sections/forms";
import { ListFilesSection } from "~/components/settings/sections/list-files";
import { ListsSection } from "~/components/settings/sections/lists";
import {
  BootstrapSection,
  ClientLookupSection,
  ConditionalSection,
} from "~/components/settings/sections/resolvers";
import { UpstreamsSection } from "~/components/settings/sections/upstreams";
import { YamlSection } from "~/components/settings/sections/yaml";
import type { SettingsContextValue } from "~/components/settings/use-blocky-config";
import {
  compact,
  SettingsContext,
  useBlockyConfig,
} from "~/components/settings/use-blocky-config";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Skeleton } from "~/components/ui/skeleton";
import type { Messages } from "~/i18n/messages/en";
import { useT } from "~/i18n/provider";
import { cn } from "~/lib/utils";

const SECTION_GROUPS = [
  {
    id: "filter",
    sections: [
      { id: "files", icon: FileText },
      { id: "lists", icon: ListFilter },
      { id: "clients", icon: Users },
      { id: "blocking", icon: ShieldBan },
    ],
  },
  {
    id: "dns",
    sections: [
      { id: "dns", icon: Globe },
      { id: "conditional", icon: Split },
      { id: "upstreams", icon: Network },
      { id: "bootstrap", icon: Rocket },
    ],
  },
  {
    id: "server",
    sections: [
      { id: "caching", icon: Database },
      { id: "clientLookup", icon: Contact },
      { id: "filtering", icon: Filter },
      { id: "queryLog", icon: ScrollText },
      { id: "network", icon: Cable },
      { id: "system", icon: Settings2 },
    ],
  },
  {
    id: "manage",
    sections: [
      { id: "backups", icon: History },
      { id: "yaml", icon: Code },
    ],
  },
] as const satisfies readonly {
  id: string;
  sections: readonly { id: string; icon: LucideIcon }[];
}[];

type SectionId = (typeof SECTION_GROUPS)[number]["sections"][number]["id"];

const SECTION_COMPONENTS = {
  lists: ListsSection,
  clients: ClientGroupsSection,
  blocking: BlockingOptionsSection,
  dns: CustomDnsSection,
  conditional: ConditionalSection,
  upstreams: UpstreamsSection,
  bootstrap: BootstrapSection,
  caching: CachingSection,
  clientLookup: ClientLookupSection,
  filtering: FilteringSection,
  queryLog: QueryLogSection,
  network: NetworkSection,
  system: SystemSection,
  backups: BackupsSection,
  yaml: YamlSection,
} satisfies Record<Exclude<SectionId, "files">, () => ReactNode>;

function SectionButton({
  id,
  icon: Icon,
  active,
  label,
  onSelect,
}: {
  id: SectionId;
  icon: LucideIcon;
  active: boolean;
  label: string;
  onSelect: (id: SectionId) => void;
}) {
  const select = useCallback(() => onSelect(id), [id, onSelect]);
  return (
    <Button
      variant={active ? "secondary" : "ghost"}
      aria-current={active ? "page" : undefined}
      className="shrink-0 justify-start md:w-full"
      onClick={select}
    >
      <Icon />
      {label}
    </Button>
  );
}

function Section({
  id,
  file,
  onSelectFile,
}: {
  id: SectionId;
  file: string | undefined;
  onSelectFile: (path: string) => void;
}) {
  if (id === "files") {
    return <ListFilesSection selected={file} onSelect={onSelectFile} />;
  }
  const Component = SECTION_COMPONENTS[id];
  return <Component />;
}

function Problems({ problems, t }: { problems: string[]; t: Messages }) {
  return (
    <div className="space-y-2 rounded-lg border border-destructive/50 bg-card p-4 text-sm">
      <p className="font-medium text-destructive">{t.settings.invalidConfig}</p>
      <ul className="list-inside list-disc font-mono text-xs">
        {problems.map((problem) => (
          <li key={problem}>{problem}</li>
        ))}
      </ul>
    </div>
  );
}

function ServerSettings({ serverId }: { serverId: string }) {
  const t = useT();
  const s = t.settings;
  const { query, save, saving } = useBlockyConfig(serverId);
  const [section, setSection] = useState<SectionId>("files");
  const [pending, setPending] = useState<SectionId | null>(null);
  const [file, setFile] = useState<string>();
  const [dirty, setDirty] = useState(false);
  const { data } = query;
  const config = data?.config;

  const select = useCallback(
    (next: SectionId) => {
      if (next === section) {
        return;
      }
      if (dirty) {
        setPending(next);
        return;
      }
      setSection(next);
    },
    [dirty, section],
  );
  const discard = useCallback(() => {
    if (pending) {
      setSection(pending);
    }
    setPending(null);
    setDirty(false);
  }, [pending]);
  const closeDialog = useCallback((open: boolean) => {
    if (!open) {
      setPending(null);
    }
  }, []);
  const keepEditing = useCallback(() => setPending(null), []);
  const openFile = useCallback(
    (path: string) => {
      setFile(path);
      select("files");
    },
    [select],
  );

  const context = useMemo((): SettingsContextValue | null => {
    if (!(data && config)) {
      return null;
    }
    return {
      serverId,
      config,
      hash: data.hash,
      text: data.text,
      files: data.files,
      canRestart: data.canRestart,
      saving,
      setDirty,
      openFile,
      async save(sections: Record<string, unknown>) {
        // Sections set to undefined are removed from the file.
        const saved = await save(compact({ ...config, ...sections }));
        if (saved) {
          setDirty(false);
        }
        return saved;
      },
    };
  }, [config, data, openFile, save, saving, serverId]);

  // biome-ignore lint/suspicious/noUnnecessaryConditions: Biome resolves useQuery to its initialData overload. https://github.com/biomejs/biome/issues/12345
  if (query.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (!data) {
    return (
      <p className="rounded-lg border bg-card p-4 text-sm text-destructive">
        {query.error?.message ?? s.loadFailed}
      </p>
    );
  }
  if (!context) {
    return <Problems problems={data.problems} t={t} />;
  }

  return (
    <SettingsContext value={context}>
      <div className="grid gap-6 md:grid-cols-[13rem_minmax(0,1fr)]">
        <nav
          aria-label={s.navigation}
          className="-mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:flex-col md:px-0"
        >
          {SECTION_GROUPS.map((group) => (
            <Fragment key={group.id}>
              <p className="hidden px-3 pt-3 pb-1 text-xs font-medium text-muted-foreground uppercase first:pt-0 md:block">
                {s.groups[group.id]}
              </p>
              {group.sections.map((entry) => (
                <SectionButton
                  key={entry.id}
                  id={entry.id}
                  icon={entry.icon}
                  label={s.sections[entry.id]}
                  active={section === entry.id}
                  onSelect={select}
                />
              ))}
            </Fragment>
          ))}
        </nav>
        <div className="min-w-0 space-y-4">
          {saving ? (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border bg-card px-4 py-3 text-sm"
            >
              <LoaderCircle className="size-4 animate-spin" />
              {data.canRestart ? s.restarting : s.saving}
            </div>
          ) : null}
          {data.canRestart ? null : (
            <p className="flex items-start gap-2 rounded-lg border bg-card px-4 py-3 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" />
              {s.noRestart}
            </p>
          )}
          <div
            aria-busy={saving}
            className={cn(saving && "pointer-events-none opacity-60")}
          >
            <Section
              key={`${section}:${data.hash}`}
              id={section}
              file={file}
              onSelectFile={setFile}
            />
          </div>
        </div>
      </div>
      <Dialog open={pending !== null} onOpenChange={closeDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{s.discardTitle}</DialogTitle>
            <DialogDescription>{s.discardDescription}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={keepEditing}>
              {s.keepEditing}
            </Button>
            <Button variant="destructive" onClick={discard}>
              {s.discard}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsContext>
  );
}

export function SettingsView({
  servers,
}: {
  servers: { id: string; name: string }[];
}) {
  const t = useT().settings;
  const [serverId, setServerId] = useState(servers[0]?.id);
  if (!serverId) {
    return null;
  }
  return (
    <div className="space-y-6">
      {servers.length > 1 ? (
        <Select value={serverId} onValueChange={setServerId}>
          <SelectTrigger aria-label={t.server} className="w-full sm:w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {servers.map((server) => (
              <SelectItem key={server.id} value={server.id}>
                {server.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      <ServerSettings key={serverId} serverId={serverId} />
    </div>
  );
}
