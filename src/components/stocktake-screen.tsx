"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StocktakeRow } from "@/components/stocktake-row";
import type { Product } from "@/lib/schemas/product";

export function StocktakeScreen() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/products", { cache: "no-store", signal: controller.signal });
        if (response.status === 401 || response.status === 403) {
          window.location.replace("/");
          return;
        }
        if (!response.ok) throw new Error("Unable to load stocktake. Please try again.");
        const result = await response.json();
        if (!controller.signal.aborted) setProducts(result.products);
      } catch {
        if (!controller.signal.aborted) setError("Unable to load stocktake. Please try again.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  return <section aria-busy={loading}>
    <Link href="/inventory" className="inline-flex items-center gap-2 text-sm text-stone-600 underline-offset-4 hover:underline">
      <ArrowLeft size={16} aria-hidden="true" />Back to inventory
    </Link>
    <h1 className="mt-6 text-3xl font-semibold tracking-tight">Stocktake</h1>
    <p className="mt-3 max-w-2xl text-sm leading-6 text-stone-600">Enter the physical count for each SKU, then review and save each row separately. Counts matching recorded stock are saved too.</p>
    {loading && <p role="status" className="mt-8 text-sm text-stone-600">Loading stocktake…</p>}
    {error && <div className="mt-8">
      <p role="alert" className="text-sm text-red-700">{error}</p>
      <Button variant="outline" className="mt-3" onClick={() => window.location.reload()}>Try again</Button>
    </div>}
    {!loading && !error && (products.length === 0
      ? <p className="mt-8 text-sm text-stone-600">No active products to count.</p>
      : <div className="mt-8 space-y-4">{products.map(product => <StocktakeRow key={product.sku} initialProduct={product} />)}</div>)}
  </section>;
}
