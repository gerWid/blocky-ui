import { redirect } from "next/navigation";
import { LoginForm } from "~/components/auth/login-form";
import { LanguageSwitcher } from "~/components/language-switcher";
import { getConfiguration } from "~/server/config";

export const dynamic = "force-dynamic";

const safeNextPattern = /^\/(?!\/)/u;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { auth } = await getConfiguration();
  const { next } = await searchParams;
  const target =
    typeof next === "string" && safeNextPattern.test(next) ? next : "/";
  if (!auth) {
    redirect(target);
  }
  return (
    <main className="container mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4 py-8">
      <div className="mb-8 flex items-center justify-between gap-4">
        <h1 className="font-title text-5xl font-bold">{"> "}BlockyUI</h1>
        <LanguageSwitcher />
      </div>
      <LoginForm next={target} />
    </main>
  );
}
