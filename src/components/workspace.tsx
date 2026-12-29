"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Boxes, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PublicUser } from "@/lib/schemas/user";

export function Workspace({ user, children }: { user: PublicUser; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const isAdmin = user.role === "admin";
  const destination = isAdmin ? "/admin" : "/inventory";
  const label = isAdmin ? "Administration" : "Inventory";
  const Icon = isAdmin ? Users : Boxes;
  const roleLabel = user.role === "manager" ? "Stock manager" : isAdmin ? "Admin" : "Viewer";

  async function signOut() {
    setPending(true);
    setError("");
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("Unable to sign out. Please try again.");
      const { csrfToken } = await csrfResponse.json();
      const response = await fetch("/api/auth/logout", {
        method: "POST", headers: { "X-CSRF-Token": csrfToken }
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error?.message ?? "Unable to sign out. Please try again.");
      }
      window.location.replace("/login");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to sign out. Please try again.");
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen md:flex" onKeyDown={event => {
      if (event.key === "Escape" && mobileOpen) {
        setMobileOpen(false);
        menuButton.current?.focus();
      }
    }}>
      <a href="#workspace-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-3 focus:text-sm focus:outline-2 focus:outline-stone-900">Skip to content</a>
      <header className="flex h-16 items-center justify-between border-b border-stone-300 bg-[#eeeae1] px-5 md:hidden">
        <Link href={destination} className="font-[family-name:var(--font-geist-pixel-square)] text-2xl">CLOUT</Link>
        <Button ref={menuButton} variant="outline" onClick={() => setMobileOpen(!mobileOpen)}
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={mobileOpen} aria-controls="workspace-navigation">
          {mobileOpen ? <X size={18} /> : <Menu size={18} />}
        </Button>
      </header>
      {mobileOpen && <button aria-label="Close navigation" onClick={() => setMobileOpen(false)}
        className="fixed inset-0 top-16 z-10 bg-stone-900/20 md:hidden" />}
      <aside id="workspace-navigation" className={`${mobileOpen ? "flex" : "hidden"} fixed bottom-0 left-0 top-16 z-20 w-60 shrink-0 flex-col overflow-y-auto border-r border-stone-300 bg-[#eeeae1] p-4 md:sticky md:top-0 md:flex md:h-screen ${collapsed ? "md:w-20" : "md:w-60"}`}>
        <div className="mb-12 hidden items-center justify-between gap-2 md:flex">
          {!collapsed && <Link href={destination} className="font-[family-name:var(--font-geist-pixel-square)] text-2xl">CLOUT</Link>}
          <Button variant="outline" className="h-9 w-9 shrink-0 px-0" onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </Button>
        </div>
        <nav aria-label="Main navigation">
          <Link href={destination} aria-current="page" title={label} onClick={() => setMobileOpen(false)}
            className="flex items-center gap-3 rounded-md border border-stone-300 bg-white/80 px-3 py-3 text-sm font-medium outline-offset-4 focus-visible:outline-2">
            <Icon size={18} className="shrink-0" aria-hidden="true" />
            <span className={collapsed ? "md:sr-only" : ""}>{label}</span>
          </Link>
        </nav>
        <div className="mt-auto space-y-4 border-t border-stone-300 pt-5">
          <div className={collapsed ? "md:sr-only" : ""}>
            <p className="truncate text-sm font-medium">{user.username}</p>
            <p className="mt-1 text-xs text-stone-600">{roleLabel}</p>
          </div>
          {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
          <Button variant="outline" disabled={pending} onClick={signOut} title="Sign out"
            className={`w-full ${collapsed ? "md:px-0" : ""}`}>
            <LogOut size={16} className="shrink-0" aria-hidden="true" />
            <span className={collapsed ? "md:sr-only" : ""}>{pending ? "Signing out…" : "Sign out"}</span>
          </Button>
        </div>
      </aside>
      <main id="workspace-content" tabIndex={-1} className="min-w-0 flex-1 px-6 py-10 md:px-12 md:py-12">{children}</main>
    </div>
  );
}
