"use client";

import { useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";
import { Button } from "@/components/ui/button";
import { sizeSchema, updateProductSchema, type Product } from "@/lib/schemas/product";

export function ProductEditForm({ product, onSaved, onCancel }: {
  product: Product; onSaved: (product: Product) => void; onCancel: () => void;
}) {
  const [expectedVersion] = useState(product.version);
  const [draft, setDraft] = useState({
    productCode: product.productCode, name: product.name, category: product.category,
    department: product.department, colour: product.colour, size: product.size,
    description: product.description, lowStockThreshold: String(product.lowStockThreshold),
    retailPrice: product.retailPriceSen === undefined ? "" : (product.retailPriceSen / 100).toFixed(2)
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const busy = useRef(false);
  const inputClass = "mt-2 min-h-11 w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base outline-none focus:border-stone-700 focus:ring-2 focus:ring-stone-300";

  function field(name: keyof typeof draft, label: string, options: InputHTMLAttributes<HTMLInputElement> = {}) {
    return <div>
      <label htmlFor={`edit-${name}`} className="text-sm font-medium">{label}</label>
      <input id={`edit-${name}`} required value={draft[name]} className={inputClass}
        aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `edit-error-${name}` : undefined}
        onChange={event => {
          setDraft({ ...draft, [name]: event.target.value });
          setErrors({ ...errors, [name]: "" });
        }} {...options} />
      {errors[name] && <p id={`edit-error-${name}`} className="mt-1 text-sm text-red-700">{errors[name]}</p>}
    </div>;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || needsRefresh) return;
    setError("");
    setErrors({});
    const input = updateProductSchema.safeParse({
      expectedVersion, productCode: draft.productCode, name: draft.name, category: draft.category,
      department: draft.department, colour: draft.colour, size: draft.size, description: draft.description,
      lowStockThreshold: Number(draft.lowStockThreshold),
      retailPriceSen: draft.retailPrice === "" ? null : Math.round(Number(draft.retailPrice) * 100)
    });
    if (!input.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of input.error.issues) {
        const name = issue.path[0] === "retailPriceSen" ? "retailPrice" : String(issue.path[0]);
        fieldErrors[name] ??= issue.message;
      }
      setErrors(fieldErrors);
      return;
    }
    busy.current = true;
    setPending(true);
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("Unable to prepare the update.");
      const { csrfToken } = await csrfResponse.json();
      const response = await fetch(`/api/products/${encodeURIComponent(product.sku)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify(input.data)
      });
      if (response.status === 401) { window.location.replace("/login"); return; }
      const result = await response.json();
      if (!response.ok) {
        setError(result.error?.message ?? "Unable to save the product. Please try again.");
        setNeedsRefresh(response.status >= 500 || result.error?.code === "PRODUCT_CHANGED"
          || response.status === 403 || response.status === 404);
        return;
      }
      onSaved(result.product);
    } catch {
      setError("Unable to confirm the save. Refresh the product before trying again.");
      setNeedsRefresh(true);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return <form id="product-editor" onSubmit={save} aria-label="Edit product" aria-busy={pending}
    className="mb-8 rounded-xl border border-stone-300 bg-white/60 p-5 md:p-7">
    <h2 className="text-xl font-semibold">Edit product</h2>
    <p className="mt-2 text-sm text-stone-600">Changing product code or colour may replace or clear this variant’s photo.</p>
    <fieldset disabled={pending || needsRefresh} className="mt-6 space-y-5 disabled:opacity-60">
      <div className="grid gap-5 md:grid-cols-2">
        <div className="md:col-span-2">
          <label htmlFor="edit-sku" className="text-sm font-medium">SKU</label>
          <input id="edit-sku" readOnly value={product.sku} aria-describedby="edit-sku-help" className={`${inputClass} bg-stone-100 font-mono text-sm`} />
          <p id="edit-sku-help" className="mt-2 text-xs text-stone-500">The SKU is permanent.</p>
        </div>
        {field("productCode", "Product code", { maxLength: 64 })}
        {field("name", "Product name", { maxLength: 120 })}
        {field("category", "Category", { maxLength: 64 })}
        {field("department", "Department", { maxLength: 64 })}
        {field("colour", "Colour", { maxLength: 64 })}
        <div>
          <label htmlFor="edit-size" className="text-sm font-medium">Size</label>
          <select id="edit-size" value={draft.size} onChange={event => setDraft({ ...draft, size: event.target.value as Product["size"] })} className={inputClass}>
            {sizeSchema.options.map(size => <option key={size}>{size}</option>)}
          </select>
        </div>
        {field("lowStockThreshold", "Low-stock threshold", { type: "number", min: 0, step: 1, max: Number.MAX_SAFE_INTEGER })}
        {field("retailPrice", "Retail price (RM, optional)", { type: "number", min: 0, step: "0.01", required: false })}
      </div>
      <div>
        <label htmlFor="edit-description" className="text-sm font-medium">Description (optional)</label>
        <textarea id="edit-description" rows={3} maxLength={2000} value={draft.description}
          onChange={event => setDraft({ ...draft, description: event.target.value })} className={inputClass} />
      </div>
    </fieldset>
    {error && <p role="alert" className="mt-5 text-sm text-red-700">{error}</p>}
    <div className="mt-5 flex flex-wrap gap-3">
      {needsRefresh ? <Button type="button" onClick={() => window.location.reload()}>Refresh product</Button>
        : <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save changes"}</Button>}
      <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>Cancel</Button>
    </div>
  </form>;
}
