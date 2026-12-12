"use client";

import { LogIn } from "lucide-react";
import type { ChangeEvent, FormEvent } from "react";
import { useCallback, useState } from "react";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useT } from "~/i18n/provider";

type LoginError = "invalidPassword" | "tooManyAttempts" | "failed";

async function signIn(
  password: string,
  next: string,
  setError: (error: LoginError | null) => void,
  setPending: (pending: boolean) => void,
) {
  setPending(true);
  setError(null);
  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (response.ok) {
      window.location.assign(next);
      return;
    }
    if (response.status === 401) {
      setError("invalidPassword");
    } else if (response.status === 429) {
      setError("tooManyAttempts");
    } else {
      setError("failed");
    }
  } catch {
    setError("failed");
  }
  setPending(false);
}

export function LoginForm({ next }: { next: string }) {
  const t = useT().login;
  const [password, setPassword] = useState("");
  const [error, setError] = useState<LoginError | null>(null);
  const [pending, setPending] = useState(false);

  const changePassword = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setPassword(event.target.value),
    [],
  );
  const submit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      signIn(password, next, setError, setPending);
    },
    [password, next],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.title}</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="password">{t.password}</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              autoFocus
              required
              value={password}
              onChange={changePassword}
              aria-invalid={error === "invalidPassword" || undefined}
            />
          </div>
          {error === null ? null : (
            <p role="alert" className="text-sm text-destructive">
              {t[error]}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={pending}>
            <LogIn />
            {t.submit}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
