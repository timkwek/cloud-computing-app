"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { createStaffSchema, type PublicUser } from "@/lib/schemas/user";

export async function saveStaff(path: string, method: "POST" | "PATCH", input: unknown) {
  const csrf = await fetch("/api/auth/csrf", { cache: "no-store" });
  if (!csrf.ok) throw new Error("Unable to prepare the save. Refresh and try again.");
  const { csrfToken } = await csrf.json();
  const response = await fetch(path, {
    method, headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
    body: JSON.stringify(input)
  });
  if (response.status === 401 || response.status === 403) {
    window.location.replace("/");
    throw new Error("Your access changed. Please sign in again.");
  }
  const result = await response.json();
  return { response, result };
}

export function StaffCreateForm({ onCreated, onCancel }: {
  onCreated: (user: PublicUser) => void; onCancel: () => void;
}) {
  const [draft, setDraft] = useState({ username: "", password: "", role: "viewer" });
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const busy = useRef(false);
  const inputClass = "mt-2 min-h-11 w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base outline-none focus:border-stone-700 focus:ring-2 focus:ring-stone-300";

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || needsRefresh) return;
    setError("");
    const input = createStaffSchema.safeParse(draft);
    if (!input.success) { setError(input.error.issues[0].message); return; }
    busy.current = true;
    setPending(true);
    try {
      const { response, result } = await saveStaff("/api/staff", "POST", input.data);
      if (!response.ok) {
        setError(result.error?.message ?? "Unable to create the account.");
        setNeedsRefresh(response.status >= 500);
        return;
      }
      setDraft({ username: "", password: "", role: "viewer" });
      onCreated(result.user);
    } catch {
      setError("Unable to confirm the save. Refresh staff accounts before trying again.");
      setNeedsRefresh(true);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return <form onSubmit={create} aria-label="Create staff account" aria-busy={pending} className="mt-6 rounded-xl border border-stone-300 bg-white/60 p-5 md:p-7">
    <h2 className="text-xl font-semibold">New staff account</h2>
    <p className="mt-2 text-sm text-stone-600">Usernames are permanent. New accounts start active.</p>
    <fieldset disabled={pending || needsRefresh} className="mt-6 grid gap-5 md:grid-cols-3">
      <div>
        <label htmlFor="staff-username" className="text-sm font-medium">Username</label>
        <input id="staff-username" required maxLength={64} autoComplete="off" autoCapitalize="none" spellCheck={false}
          value={draft.username} onChange={event => setDraft({ ...draft, username: event.target.value })} className={inputClass} />
      </div>
      <div>
        <label htmlFor="staff-password" className="text-sm font-medium">Password</label>
        <input id="staff-password" type="password" required minLength={8} maxLength={1024} autoComplete="new-password"
          aria-describedby="staff-password-help" value={draft.password}
          onChange={event => setDraft({ ...draft, password: event.target.value })} className={inputClass} />
        <p id="staff-password-help" className="mt-2 text-xs text-stone-500">At least 8 characters.</p>
      </div>
      <div>
        <label htmlFor="staff-role" className="text-sm font-medium">Role</label>
        <select id="staff-role" value={draft.role} onChange={event => setDraft({ ...draft, role: event.target.value })} className={inputClass}>
          <option value="viewer">Viewer</option><option value="manager">Stock manager</option>
        </select>
      </div>
    </fieldset>
    {error && <p role="alert" className="mt-5 text-sm text-red-700">{error}</p>}
    <div className="mt-5 flex flex-wrap gap-3">
      {needsRefresh ? <Button type="button" onClick={() => window.location.reload()}>Refresh staff accounts</Button>
        : <Button type="submit" disabled={pending}>{pending ? "Creating…" : "Create account"}</Button>}
      <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>Cancel</Button>
    </div>
  </form>;
}
