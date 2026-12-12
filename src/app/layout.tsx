import { Geist, Jersey_15 } from "next/font/google";
import { Toaster } from "sonner";
import { Pattern } from "~/components/dashboard/pattern";
import { getConfiguration } from "~/server/config";
import { TRPCReactProvider } from "~/trpc/react";

import "../styles/globals.css";
import { DemoModeProvider } from "~/components/dashboard/demo-mode";
import { I18nProvider } from "~/i18n/provider";
import { getLocale } from "~/i18n/server";
import { cn } from "~/lib/utils";

export async function generateMetadata() {
  const { instanceName } = await getConfiguration();

  return {
    title: instanceName ? `BlockyUI @ ${instanceName}` : "BlockyUI",
    description: "A modern UI for Blocky DNS",
    icons: {
      icon: [
        {
          url: "/icon",
          type: "image/png",
        },
      ],
    },
  };
}

const geist = Geist({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist",
});

const jersey15 = Jersey_15({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  variable: "--font-jersey15",
});

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [{ demoMode }, locale] = await Promise.all([
    getConfiguration(),
    getLocale(),
  ]);

  return (
    <html
      className={cn(geist.variable, jersey15.variable, "dark", "font-sans")}
      lang={locale}
    >
      <body>
        <I18nProvider initialLocale={locale}>
          {demoMode ? (
            <DemoModeProvider>{children}</DemoModeProvider>
          ) : (
            <TRPCReactProvider>{children}</TRPCReactProvider>
          )}
        </I18nProvider>
        <Toaster />
        <Pattern />
      </body>
    </html>
  );
}
