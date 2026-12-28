"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Shirt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StockAdjustmentForm } from "@/components/stock-adjustment-form";
import { StockHistory } from "@/components/stock-history";
import { ProductEditForm } from "@/components/product-edit-form";
import { ProductStatusControls } from "@/components/product-status-controls";
import type { Product } from "@/lib/schemas/product";

export function ProductDetails({ product, canManage }: { product: Product; canManage: boolean }) {
  const router = useRouter();
  const canUpload = canManage && product.active;
  const [showEditor, setShowEditor] = useState(false);
  const [edited, setEdited] = useState(false);
  const [imageKey, setImageKey] = useState(product.imageKey);
  const [imageError, setImageError] = useState(false);
  const [imageAttempt, setImageAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const imageUrl = `/api/products/${encodeURIComponent(product.sku)}/image`;
  const status = !product.active ? "Archived" : product.quantity === 0 ? "Out of stock"
    : product.quantity <= product.lowStockThreshold ? "Low stock" : "In stock";
  const details = [
    ["Product code", product.productCode], ["Category", product.category],
    ["Department", product.department], ["Colour", product.colour],
    ["Size", product.size], ["Low-stock threshold", product.lowStockThreshold]
  ];
  if (product.retailPriceSen !== undefined) {
    details.push(["Retail price", new Intl.NumberFormat("en-MY", {
      style: "currency", currency: "MYR"
    }).format(product.retailPriceSen / 100)]);
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const file = form.get("image");
    setError("");
    setMessage("");
    if (!(file instanceof File) || file.size === 0) {
      setError("Choose a JPEG or PNG image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("Images must be 2 MiB or smaller.");
      return;
    }
    setPending(true);
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("Unable to upload the photo. Please try again.");
      const { csrfToken } = await csrfResponse.json();
      const response = await fetch(imageUrl, {
        method: "POST", headers: { "X-CSRF-Token": csrfToken }, body: form
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to upload the photo. Please try again.");
      setImageKey(result.imageKey);
      setImageError(false);
      setMessage("Photo updated for all sizes in this colour.");
      formElement.reset();
      router.refresh();
    } catch (error) {
      setError(error instanceof TypeError ? "Unable to connect. Please try again."
        : error instanceof Error ? error.message : "Unable to upload the photo. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section>
      <Link href="/inventory" className="inline-flex items-center gap-2 text-sm text-stone-600 underline-offset-4 hover:underline">
        <ArrowLeft size={16} aria-hidden="true" />Back to inventory
      </Link>
      <header className="mb-8 mt-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="min-w-0 break-words text-3xl font-semibold tracking-tight">{product.name}</h1>
          {canManage && <Button variant="outline" disabled={showEditor} aria-expanded={showEditor} aria-controls="product-editor" onClick={() => {
            setEdited(false);
            setShowEditor(true);
          }}>Edit product</Button>}
        </div>
        <p className="mt-3 break-all font-mono text-sm text-stone-500">{product.sku}</p>
        {edited && <p role="status" className="mt-3 text-sm text-green-800">Product updated.</p>}
      </header>
      {showEditor && <ProductEditForm product={product} onCancel={() => setShowEditor(false)} onSaved={updated => {
        setImageKey(updated.imageKey);
        setImageError(false);
        setImageAttempt(attempt => attempt + 1);
        setShowEditor(false);
        setEdited(true);
        router.refresh();
      }} />}
      <div className="grid gap-8 lg:grid-cols-2">
        <div>
          <div className="flex min-h-72 items-center justify-center overflow-hidden rounded-xl border border-stone-300 bg-white/60">
            {imageKey && !imageError ? (
              <Image unoptimized src={`${imageUrl}?key=${encodeURIComponent(imageKey)}&attempt=${imageAttempt}`}
                alt={`${product.name} in ${product.colour}`} width={640} height={800}
                className="max-h-[480px] w-full object-contain" onError={() => setImageError(true)} />
            ) : (
              <div className="p-8 text-center text-stone-500">
                <Shirt size={44} strokeWidth={1} className="mx-auto mb-4" aria-hidden="true" />
                <p className="text-sm">{imageError ? "The photo could not be loaded." : "No product photo"}</p>
                {imageError && <Button variant="outline" className="mt-4" onClick={() => {
                  setImageError(false);
                  setImageAttempt(imageAttempt + 1);
                }}>Try again</Button>}
              </div>
            )}
          </div>
          <p className="mt-3 text-xs text-stone-500">Shared by all sizes in {product.colour}.</p>
          {canUpload && <form onSubmit={upload} aria-label="Product photo" aria-busy={pending} className="mt-6 rounded-xl border border-stone-300 p-5">
            <label htmlFor="product-photo" className="text-sm font-medium">Choose photo</label>
            <p id="photo-help" className="mt-2 text-xs text-stone-600">JPEG or PNG, up to 2 MiB. Replaces the photo for every size in this colour.</p>
            <input id="product-photo" name="image" type="file" accept="image/jpeg,image/png" required
              disabled={pending} aria-describedby="photo-help" className="mt-4 block w-full min-w-0 text-sm file:mr-3 file:rounded-md file:border file:border-stone-300 file:bg-white file:px-3 file:py-2 file:text-sm" />
            {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
            {message && <p role="status" className="mt-3 text-sm text-green-800">{message}</p>}
            <Button type="submit" disabled={pending} className="mt-4">{pending ? "Uploading…" : imageKey ? "Replace photo" : "Upload photo"}</Button>
          </form>}
        </div>
        <div>
          <div className="rounded-xl border border-stone-300 bg-white/60 p-6">
            <h2 className="text-sm font-medium text-stone-600">Stock balance</h2>
            <p className="mt-3 text-4xl font-semibold tabular-nums">{product.quantity}<span className="ml-2 text-base font-normal text-stone-500">units</span></p>
            <p className="mt-3 text-sm text-stone-600">{status}</p>
          </div>
          {canUpload && <StockAdjustmentForm product={product} />}
          {canManage && <ProductStatusControls product={product} disabled={showEditor || pending} />}
          <dl className="mt-6 divide-y divide-stone-200">
            {details.map(([label, value]) => <div key={label} className="flex justify-between gap-6 py-4 text-sm">
              <dt className="text-stone-500">{label}</dt>
              <dd className="min-w-0 break-words text-right">{value}</dd>
            </div>)}
          </dl>
          {product.description && <div className="mt-6">
            <h2 className="text-sm font-medium">Description</h2>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-stone-600">{product.description}</p>
          </div>}
        </div>
      </div>
      <StockHistory key={`${product.sku}-${product.version}`} sku={product.sku} />
    </section>
  );
}
