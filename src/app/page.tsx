import Link from "next/link";
import { ArrowUpRight, Boxes } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="min-h-screen overflow-x-hidden">
      <header className="flex items-center justify-between border-b border-stone-300/70 px-6 py-5 md:px-12">
        <span className="font-[family-name:var(--font-geist-pixel-square)] text-2xl tracking-tight">CLOUT</span>
        <span className="text-xs font-medium uppercase tracking-[0.2em] text-stone-500">Inventory</span>
      </header>
      <section className="mx-auto flex min-h-[calc(100vh-82px)] max-w-6xl flex-col justify-center px-6 py-24 md:px-12">
        <div className="mb-8 flex h-12 w-12 items-center justify-center rounded-xl border border-stone-300 bg-white/70">
          <Boxes aria-hidden="true" size={22} strokeWidth={1.5} />
        </div>
        <h1 className="max-w-5xl text-5xl font-semibold tracking-tight md:text-7xl">Inventory in its place.</h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-stone-600">
          One workspace for CLOUT products, stock counts and movement history.
        </p>
        <div className="mt-10">
          <Button asChild><Link href="/inventory">Open inventory <ArrowUpRight size={16} /></Link></Button>
        </div>
        <p className="mt-16 border-t border-stone-300 pt-5 text-sm text-stone-500">
          The catalogue and sign-in flow arrive in the next milestone.
        </p>
      </section>
    </main>
  );
}
