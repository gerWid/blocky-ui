"use client";

import { LayoutDashboard, LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { useCallback } from "react";
import { LanguageSwitcher } from "~/components/language-switcher";
import { Button } from "~/components/ui/button";
import { useT } from "~/i18n/provider";

export function AppHeader({
  active,
  showSettings,
  authEnabled,
}: {
  active: "dashboard" | "settings";
  showSettings: boolean;
  authEnabled: boolean;
}) {
  const t = useT().navigation;
  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/login");
  }, []);
  return (
    <header className="mb-8 flex flex-wrap items-center justify-between gap-4 sm:mb-10">
      <h1 className="font-title text-5xl font-bold sm:text-6xl">
        <Link href="/">{"> "}BlockyUI</Link>
      </h1>
      <div className="flex flex-wrap items-center gap-2">
        {showSettings ? (
          <nav aria-label={t.label} className="flex gap-1">
            <Button
              asChild
              size="sm"
              variant={active === "dashboard" ? "secondary" : "ghost"}
            >
              <Link
                href="/"
                aria-current={active === "dashboard" ? "page" : undefined}
              >
                <LayoutDashboard />
                {t.dashboard}
              </Link>
            </Button>
            <Button
              asChild
              size="sm"
              variant={active === "settings" ? "secondary" : "ghost"}
            >
              <Link
                href="/settings"
                aria-current={active === "settings" ? "page" : undefined}
              >
                <Settings />
                {t.settings}
              </Link>
            </Button>
          </nav>
        ) : null}
        <LanguageSwitcher />
        {authEnabled ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={logout}
            aria-label={t.logout}
          >
            <LogOut />
            <span className="hidden sm:inline">{t.logout}</span>
          </Button>
        ) : null}
      </div>
    </header>
  );
}
