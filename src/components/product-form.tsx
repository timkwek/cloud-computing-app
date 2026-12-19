"use client";

import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import { Button } from "@/components/ui/button";
import { createProductSchema, sizeSchema, type Product } from "@/lib/schemas/product";

export function ProductForm({ onCreated, onCancel }: {
  onCreated: (product: Product) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState({
    productCode: "", name: "", category: "", department: "Unisex", colour: "",
    size: "M", lowStockThreshold: "5", retailPrice: "", description: ""
  });
  const [customSku, setCustomSku] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const colourCode = draft.colour.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");
  const suggestedSku = draft.productCode.trim() && colourCode
    ? [draft.productCode.trim().toUpperCase(), colourCode, draft.size].join("-")
    : "";
  const sku = customSku ?? suggestedSku;
  const inputClass = "mt-2 min-h-11 w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base outline-none focus:border-stone-700 focus:ring-2 focus:ring-stone-300";

  function field(name: keyof typeof draft, label: string, options: InputHTMLAttributes<HTMLInputElement> = {}) {
    return (
      <div>
        <label htmlFor={`product-${name}`} className="text-sm font-medium">{label}</label>
        <input id={`product-${name}`} name={name} required value={draft[name]}
          onChange={event => {
            setDraft({ ...draft, [name]: event.target.value });
            setErrors({ ...errors, [name]: "" });
          }}
          className={inputClass} aria-invalid={Boolean(errors[name])}
          aria-describedby={errors[name] ? `error-${name}` : undefined} {...options} />
        {errors[name] && <p id={`error-${name}`} className="mt-1 text-sm text-red-700">{errors[name]}</p>}
      </div>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setError("");
    const input = createProductSchema.safeParse({
      sku, productCode: draft.productCode, name: draft.name, category: draft.category,
      department: draft.department, colour: draft.colour, size: draft.size,
      description: draft.description, lowStockThreshold: Number(draft.lowStockThreshold),
      retailPriceSen: draft.retailPrice === "" ? undefined : Math.round(Number(draft.retailPrice) * 100)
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

    setPending(true);
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("Unable to save. Please try again.");
      const { csrfToken } = await csrfResponse.json();
      const response = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify(input.data)
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const result = await response.json();
      if (!response.ok) {
        if (result.error?.code === "SKU_EXISTS") {
          setErrors({ sku: result.error.message });
          return;
        }
        throw new Error(result.error?.message ?? "Unable to save. Please try again.");
      }
      onCreated(result.product);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to save. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} aria-busy={pending} aria-label="Create product" className="mt-6 rounded-xl border border-stone-300 bg-white/60 p-5 md:p-7">
      <h2 className="text-xl font-semibold">New product variant</h2>
      <p className="mt-2 text-sm text-stone-600">Each colour and size has its own SKU. New variants start with zero stock.</p>
      <fieldset disabled={pending} className="mt-6 space-y-5 disabled:opacity-60">
        <div className="grid gap-5 md:grid-cols-2">
          {field("productCode", "Product code", { maxLength: 64 })}
          {field("name", "Product name", { maxLength: 120 })}
          {field("category", "Category", { maxLength: 64 })}
          {field("department", "Department", { maxLength: 64 })}
          {field("colour", "Colour", { maxLength: 64 })}
          <div>
            <label htmlFor="product-size" className="text-sm font-medium">Size</label>
            <select id="product-size" value={draft.size} onChange={event => setDraft({ ...draft, size: event.target.value })} className={inputClass}>
              {sizeSchema.options.map(size => <option key={size}>{size}</option>)}
            </select>
          </div>
          <div className="md:col-span-2">
            <label htmlFor="product-sku" className="text-sm font-medium">SKU</label>
            <input id="product-sku" required maxLength={64} value={sku} onChange={event => {
              setCustomSku(event.target.value);
              setErrors({ ...errors, sku: "" });
            }}
              className={`${inputClass} font-mono`} aria-invalid={Boolean(errors.sku)} aria-describedby="sku-help sku-error" />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p id="sku-help" className="text-xs text-stone-600">The SKU is permanent once saved.</p>
              {customSku !== null && <button type="button" onClick={() => {
                setCustomSku(null);
                setErrors({ ...errors, sku: "" });
              }} className="text-xs underline underline-offset-4">Use suggested SKU</button>}
            </div>
            <p id="sku-error" className="mt-1 text-sm text-red-700">{errors.sku}</p>
          </div>
          {field("lowStockThreshold", "Low-stock threshold", { type: "number", min: 0, step: 1 })}
          {field("retailPrice", "Retail price (RM, optional)", { type: "number", min: 0, step: "0.01", required: false })}
        </div>
        <div>
          <label htmlFor="product-description" className="text-sm font-medium">Description (optional)</label>
          <textarea id="product-description" maxLength={2000} rows={3} value={draft.description}
            onChange={event => setDraft({ ...draft, description: event.target.value })} className={inputClass} />
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit">{pending ? "Saving…" : "Save product"}</Button>
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        </div>
      </fieldset>
    </form>
  );
}
