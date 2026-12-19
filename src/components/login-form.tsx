"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";

export function LoginForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const inputClass = "mt-2 h-11 w-full rounded-md border border-stone-300 bg-white px-3 text-base outline-none transition-colors focus:border-stone-700 focus:ring-2 focus:ring-stone-300 disabled:opacity-60";

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");

    try {
      const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("Unable to sign in. Please try again.");
      const { csrfToken } = await csrfResponse.json();
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify({ username: form.get("username"), password: form.get("password") })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to sign in. Please try again.");
      window.location.replace(result.user.role === "admin" ? "/admin" : "/inventory");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to sign in. Please try again.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={signIn} className="mt-8 space-y-5" aria-busy={pending}>
      <div>
        <label htmlFor="username" className="text-sm font-medium">Username</label>
        <input id="username" name="username" autoComplete="username" autoCapitalize="none"
          spellCheck={false} required maxLength={64} disabled={pending} className={inputClass} />
      </div>
      <div>
        <label htmlFor="password" className="text-sm font-medium">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password"
          required maxLength={1024} disabled={pending} className={inputClass} />
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <Button type="submit" disabled={pending} className="h-11 w-full">
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
