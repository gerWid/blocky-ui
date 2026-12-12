"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ChangeEvent } from "react";
import { useCallback, useState } from "react";
import { SaveBar, SectionCard } from "~/components/settings/editors";
import {
  notifyConfigError,
  notifySaved,
  useSettings,
} from "~/components/settings/use-blocky-config";
import { Textarea } from "~/components/ui/textarea";
import { useT } from "~/i18n/provider";
import { useTRPC } from "~/trpc/react";

export function YamlSection() {
  const t = useT();
  const y = t.settings.yaml;
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { serverId, hash, text, setDirty } = useSettings();
  const [draft, setDraft] = useState(text);
  const saveText = useMutation(
    trpc.blockyConfig.saveText.mutationOptions({
      onSettled: () =>
        queryClient.invalidateQueries(trpc.blockyConfig.pathFilter()),
    }),
  );
  const { mutateAsync } = saveText;
  const change = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>) => {
      setDraft(event.target.value);
      setDirty(true);
    },
    [setDirty],
  );
  const reset = useCallback(() => {
    setDraft(text);
    setDirty(false);
  }, [setDirty, text]);
  const save = useCallback(async () => {
    try {
      notifySaved(await mutateAsync({ serverId, hash, text: draft }), t);
      setDirty(false);
    } catch (error) {
      notifyConfigError(error, t);
    }
  }, [draft, hash, mutateAsync, serverId, setDirty, t]);

  return (
    <div className="space-y-6">
      <SectionCard title={y.title} description={y.description}>
        <Textarea
          value={draft}
          onChange={change}
          aria-label={y.title}
          spellCheck={false}
          className="max-h-[70vh] min-h-96 font-mono text-xs"
        />
      </SectionCard>
      <SaveBar
        dirty={draft !== text}
        problems={[]}
        onSave={save}
        onReset={reset}
      />
    </div>
  );
}
