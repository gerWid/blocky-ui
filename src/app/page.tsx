import { AppHeader } from "~/components/app-header";
import { ConnectedDashboard } from "~/components/dashboard/connected-dashboard";
import { DEFAULT_DEMO_CONFIGURATION, demoServers } from "~/demo/config";
import { getConfiguration } from "~/server/config";
import { serverSummaries } from "~/server/config/servers";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configuration = await getConfiguration();
  const servers = configuration.demoMode
    ? demoServers(DEFAULT_DEMO_CONFIGURATION.serverCount)
    : serverSummaries(configuration);

  return (
    <main className="container mx-auto max-w-5xl px-4 py-8 sm:py-10">
      <AppHeader
        active="dashboard"
        showSettings={!configuration.demoMode}
        authEnabled={Boolean(configuration.auth)}
      />

      <ConnectedDashboard servers={servers} demoMode={configuration.demoMode} />
    </main>
  );
}
