"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ChevronDown, Plus, RefreshCw, Shirt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductForm } from "@/components/product-form";
import type { Product, ProductFilters } from "@/lib/schemas/product";

function stockStatus(product: Product) {
  if (!product.active) return "Archived";
  if (product.quantity === 0) return "Out of stock";
  return product.quantity <= product.lowStockThreshold ? "Low stock" : "In stock";
}

async function fetchProducts(filters: ProductFilters, signal: AbortSignal): Promise<Product[]> {
  const query = new URLSearchParams(filters);
  const response = await fetch(`/api/products?${query}`, { cache: "no-store", signal });
  if (response.status === 401 || response.status === 403) {
    window.location.replace("/");
    return [];
  }
  if (!response.ok) throw new Error("Unable to load inventory. Please try again.");
  return (await response.json()).products;
}

export function InventoryCatalogue({ canCreate }: { canCreate: boolean }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [created, setCreated] = useState<Product | null>(null);
  const [search, setSearch] = useState("");
  const [stock, setStock] = useState<ProductFilters["stock"]>("all");
  const [status, setStatus] = useState<"active" | "archived">("active");
  const [filters, setFilters] = useState<ProductFilters>({ search: "", stock: "all" });
  const hasFilters = filters.search !== "" || filters.stock !== "all";

  function loadProducts(nextFilters = filters) {
    setLoading(true);
    setError("");
    setFilters({ ...nextFilters });
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = search.trim();
    setSearch(trimmed);
    loadProducts({ search: trimmed, stock, status });
  }

  function clearFilters() {
    setSearch("");
    setStock("all");
    setStatus("active");
    loadProducts({ search: "", stock: "all" });
  }

  useEffect(() => {
    const controller = new AbortController();
    fetchProducts(filters, controller.signal)
      .then(products => { if (!controller.signal.aborted) setProducts(products); })
      .catch(() => { if (!controller.signal.aborted) setError("Unable to load inventory. Please try again."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters]);

  const groups = new Map<string, Product[]>();
  for (const product of products) {
    const variants = groups.get(product.productCode) ?? [];
    variants.push(product);
    groups.set(product.productCode, variants);
  }

  function productCreated(product: Product) {
    setCreated(product);
    setShowForm(false);
    loadProducts();
  }

  return (
    <section aria-busy={loading}>
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Inventory</h1>
          <p className="mt-3 text-sm text-stone-600">Product variants and stock balances.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {canCreate && <Button asChild variant="outline"><Link href="/stocktake">Stocktake</Link></Button>}
          <Button variant="outline" onClick={() => loadProducts()} disabled={loading} aria-label="Refresh inventory">
            <RefreshCw size={16} aria-hidden="true" />
          </Button>
          {canCreate && <Button disabled={showForm} onClick={() => { setShowForm(true); setCreated(null); }} aria-expanded={showForm}>
            <Plus size={16} aria-hidden="true" />New product
          </Button>}
        </div>
      </div>
      <form onSubmit={applyFilters} aria-label="Inventory filters" className="mt-6 flex flex-wrap items-end gap-4 rounded-xl border border-stone-300 bg-white/60 p-5">
        <div className="min-w-0 flex-1 basis-60">
          <label htmlFor="inventory-search" className="text-sm font-medium">Search SKU or name</label>
          <input id="inventory-search" type="search" maxLength={120} value={search} disabled={loading}
            onChange={event => setSearch(event.target.value)} placeholder="e.g. Cotton or TEE001"
            className="mt-2 min-h-11 w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base outline-none focus:border-stone-700 focus:ring-2 focus:ring-stone-300" />
        </div>
        <div className="min-w-0 flex-1 basis-48">
          <label htmlFor="inventory-stock" className="text-sm font-medium">Stock</label>
          <select id="inventory-stock" value={stock} disabled={loading}
            onChange={event => setStock(event.target.value as ProductFilters["stock"])}
            className="mt-2 min-h-11 w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base outline-none focus:border-stone-700 focus:ring-2 focus:ring-stone-300">
            <option value="all">All stock</option>
            <option value="low">Low stock (includes zero)</option>
          </select>
        </div>
        <div className="min-w-0 flex-1 basis-40">
          <label htmlFor="inventory-status" className="text-sm font-medium">Products</label>
          <select id="inventory-status" value={status} disabled={loading}
            onChange={event => setStatus(event.target.value as "active" | "archived")}
            className="mt-2 min-h-11 w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base outline-none focus:border-stone-700 focus:ring-2 focus:ring-stone-300">
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={loading}>Apply filters</Button>
          <Button type="button" variant="outline" disabled={loading || (!search && stock === "all" && status === "active" && filters.status !== "archived" && !hasFilters)} onClick={clearFilters}>Clear filters</Button>
        </div>
      </form>
      {showForm && <ProductForm onCreated={productCreated} onCancel={() => setShowForm(false)} />}
      {created && <p role="status" className="mt-6 text-sm text-green-800">Created {created.sku} with zero stock.</p>}
      {loading && <p role="status" className="mt-10 text-sm text-stone-600">Loading inventory…</p>}
      {error && <div className="mt-8 rounded-lg border border-red-200 bg-red-50 p-5">
        <p role="alert" className="text-sm text-red-700">{error}</p>
        <Button variant="outline" onClick={() => loadProducts()} className="mt-3">Try again</Button>
      </div>}
      {!loading && !error && products.length === 0 && <div className="mt-10 rounded-xl border border-dashed border-stone-300 p-10 text-center">
        <h2 className="font-medium">{hasFilters ? "No matching variants" : filters.status === "archived" ? "No archived products" : "No active products"}</h2>
        <p className="mt-2 text-sm text-stone-600">{hasFilters ? "Try another search or clear the filters."
          : filters.status === "archived" ? "Archived products will appear here."
            : canCreate ? "Add a product variant to start the catalogue." : "Products will appear here when a stock manager adds them."}</p>
      </div>}
      {!loading && !error && products.length > 0 && <div className="mt-8">
        <p className="mb-4 text-xs text-stone-500">{products.length} {products.length === 1 ? "variant" : "variants"} across {groups.size} {groups.size === 1 ? "design" : "designs"}{filters.status === "archived" && " · Archived"}{hasFilters && " · Filtered results"}</p>
        <div className="space-y-3">
          {[...groups].map(([code, variants], index) => {
            const first = variants[0];
            const units = variants.reduce((total, product) => total + product.quantity, 0);
            return (
              <details key={code} open={created?.productCode === code || index === 0} className="group rounded-xl border border-stone-300 bg-white/60">
                <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl p-4 outline-offset-4 focus-visible:outline-2 sm:flex sm:gap-4 md:p-5">
                  <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-stone-500 sm:flex"><Shirt size={22} strokeWidth={1.5} aria-hidden="true" /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words text-sm font-semibold">{first.name}</h2>
                    <p className="mt-1 break-words text-xs text-stone-500"><span className="font-mono">{code}</span> · {variants.length} {variants.length === 1 ? "variant" : "variants"}</p>
                  </div>
                  <span className="col-start-1 row-start-2 shrink-0 text-sm tabular-nums">{units} units{hasFilters && " shown"}</span>
                  <ChevronDown size={16} className="col-start-2 row-span-2 row-start-1 shrink-0 text-stone-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                </summary>
                <div className="hidden overflow-x-auto border-t border-stone-200 lg:block">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">{first.name} variants</caption>
                    <thead className="bg-stone-50 text-xs text-stone-500">
                      <tr>{["SKU", "Colour", "Size", "Units", "Threshold", "Status"].map(label => <th key={label} scope="col" className="px-5 py-3 font-medium">{label}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {variants.map(product => <tr key={product.sku}>
                        <td className="break-all px-5 py-4 font-mono text-xs">
                          <Link href={`/inventory/${encodeURIComponent(product.sku)}`} className="underline decoration-stone-300 underline-offset-4 hover:decoration-stone-800">{product.sku}</Link>
                        </td>
                        <td className="px-5 py-4">{product.colour}</td><td className="px-5 py-4">{product.size}</td>
                        <td className="px-5 py-4 tabular-nums">{product.quantity}</td><td className="px-5 py-4 tabular-nums">{product.lowStockThreshold}</td>
                        <td className="px-5 py-4 text-xs">{stockStatus(product)}</td>
                      </tr>)}
                    </tbody>
                  </table>
                </div>
                <div className="divide-y divide-stone-200 border-t border-stone-200 lg:hidden">
                  {variants.map(product => <div key={product.sku} className="p-4">
                    <Link href={`/inventory/${encodeURIComponent(product.sku)}`} className="break-all font-mono text-xs underline decoration-stone-300 underline-offset-4">{product.sku}</Link>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <p className="text-sm">{product.colour} / {product.size}</p>
                      <p className="text-sm tabular-nums">{product.quantity} units</p>
                    </div>
                    <p className="mt-2 text-xs text-stone-500">{stockStatus(product)} · Threshold {product.lowStockThreshold}</p>
                  </div>)}
                </div>
              </details>
            );
          })}
        </div>
      </div>}
    </section>
  );
}
