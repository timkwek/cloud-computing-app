"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { StaffCreateForm, saveStaff } from "@/components/staff-create-form";
import type { PublicUser } from "@/lib/schemas/user";

function StaffAccount({ user, onSaved, onRefresh }: {
  user: PublicUser; onSaved: (user: PublicUser) => void; onRefresh: () => void;
}) {
  const [role, setRole] = useState(user.role);
  const [active, setActive] = useState(user.active);
  const [review, setReview] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const protectedAccount = user.role === "admin" || user.username === "admin";
  const inputClass = "mt-2 min-h-11 w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base outline-none focus:border-stone-700 focus:ring-2 focus:ring-stone-300";

  async function save() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      const { response, result } = await saveStaff(`/api/staff/${encodeURIComponent(user.username)}`, "PATCH", {
        expectedVersion: user.version ?? 1, role, active
      });
      if (!response.ok) { setError(result.error?.message ?? "Unable to save the account. Refresh and try again."); return; }
      onSaved(result.user);
    } catch {
      setError("Unable to confirm the save. Refresh staff accounts before trying again.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return <li className="p-5 md:p-6" aria-label={`Account ${user.username}`} aria-busy={pending}>
    <div className="flex flex-wrap items-start justify-between gap-5">
      <div className="min-w-0 flex-1 basis-48">
        <h3 className="break-all font-mono text-sm font-medium">{user.username}</h3>
        <p className="mt-2 text-sm text-stone-600">{user.role === "admin" ? "Admin" : user.role === "manager" ? "Stock manager" : "Viewer"} · {user.active ? "Active" : "Inactive"}</p>
      </div>
      {protectedAccount ? <p className="text-sm text-stone-500">Protected administrator account</p>
        : <fieldset disabled={pending || review || Boolean(error)} className="grid w-full gap-4 sm:w-auto sm:grid-cols-2">
          <div>
            <label htmlFor={`role-${user.username}`} className="text-sm font-medium">Role</label>
            <select id={`role-${user.username}`} value={role} onChange={event => setRole(event.target.value as PublicUser["role"])} className={inputClass}>
              <option value="viewer">Viewer</option><option value="manager">Stock manager</option>
            </select>
          </div>
          <div>
            <label htmlFor={`status-${user.username}`} className="text-sm font-medium">Status</label>
            <select id={`status-${user.username}`} value={active ? "active" : "inactive"} onChange={event => setActive(event.target.value === "active")} className={inputClass}>
              <option value="active">Active</option><option value="inactive">Inactive</option>
            </select>
          </div>
        </fieldset>}
    </div>
    {!protectedAccount && <div className="mt-4">
      {review ? <div role="group" aria-label={`Confirm changes for ${user.username}`}>
        <p className="text-sm">Set this account to {role === "manager" ? "stock manager" : "viewer"} and {active ? "active" : "inactive"}?{!active && " The user will lose access on their next request."}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button disabled={pending || Boolean(error)} onClick={save}>{pending ? "Saving…" : "Confirm changes"}</Button>
          <Button variant="outline" disabled={pending} onClick={() => setReview(false)}>Cancel</Button>
        </div>
      </div> : <Button variant="outline" disabled={Boolean(error) || (role === user.role && active === user.active)} onClick={() => setReview(true)}>Review changes</Button>}
    </div>}
    {error && <div className="mt-4">
      <p role="alert" className="text-sm text-red-700">{error}</p>
      <Button variant="outline" onClick={onRefresh} className="mt-3">Refresh staff accounts</Button>
    </div>}
  </li>;
}

export function StaffManagement() {
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [showCreate, setShowCreate] = useState(false);
  const [message, setMessage] = useState("");

  function refresh() {
    setLoading(true);
    setError("");
    setAttempt(value => value + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/staff", { cache: "no-store", signal: controller.signal });
        if (response.status === 401 || response.status === 403) { window.location.replace("/"); return; }
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) setUsers(result.users);
      } catch {
        if (!controller.signal.aborted) setError("Unable to load staff accounts. Please try again.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  return <section aria-busy={loading}>
    <div className="flex flex-wrap items-start justify-between gap-5">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Administration</h1>
        <p className="mt-3 text-sm text-stone-600">Staff accounts and application access.</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" disabled={loading || showCreate} onClick={refresh}>Refresh accounts</Button>
        <Button disabled={loading || showCreate || Boolean(error)} onClick={() => { setShowCreate(true); setMessage(""); }}>New staff account</Button>
      </div>
    </div>
    {showCreate && <StaffCreateForm onCancel={() => setShowCreate(false)} onCreated={user => {
      setShowCreate(false);
      setMessage(`Created ${user.username}.`);
      refresh();
    }} />}
    {message && <p role="status" className="mt-6 text-sm text-green-800">{message}</p>}
    <h2 className="mt-8 text-xl font-semibold">Staff accounts</h2>
    {loading ? <p role="status" className="mt-6 text-sm text-stone-600">Loading staff accounts…</p>
      : error ? <div className="mt-6">
        <p role="alert" className="text-sm text-red-700">{error}</p>
        <Button variant="outline" className="mt-3" onClick={refresh}>Try again</Button>
      </div> : users.length === 0 ? <p className="mt-6 text-sm text-stone-600">No staff accounts found.</p>
        : <ul aria-label="Staff accounts" className="mt-5 divide-y divide-stone-200 rounded-xl border border-stone-300 bg-white/60">
          {users.map(user => <StaffAccount key={`${user.username}-${user.version ?? 1}`} user={user} onRefresh={refresh} onSaved={saved => {
            setUsers(current => current.map(account => account.username === saved.username ? saved : account));
            setMessage(`Updated ${saved.username}.`);
          }} />)}
        </ul>}
  </section>;
}
