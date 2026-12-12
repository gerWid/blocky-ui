import { redirect } from "next/navigation";
import { AppHeader } from "~/components/app-header";
import { SettingsSetup } from "~/components/settings/settings-setup";
import { SettingsView } from "~/components/settings/settings-view";
import { getConfiguration } from "~/server/config";
import { serverSummaries } from "~/server/config/servers";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const configuration = await getConfiguration();
  if (configuration.demoMode) {
    redirect("/");
  }
  const servers = serverSummaries(configuration)
    .filter((server) => server.hasConfig)
    .map(({ id, name }) => ({ id, name }));

  return (
    <main className="container mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <AppHeader
        active="settings"
        showSettings
        authEnabled={Boolean(configuration.auth)}
      />
      {servers.length ? <SettingsView servers={servers} /> : <SettingsSetup />}
    </main>
  );
}
