"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { countReasonSchema, stockAdjustmentSchema, type StockAdjustment } from "@/lib/schemas/movement";
import type { Product } from "@/lib/schemas/product";

type Count = Extract<StockAdjustment, { type: "count" }>;
const reasonLabels: Record<string, string> = {
  routine_stocktake: "Routine stocktake", discrepancy_correction: "Discrepancy correction", audit: "Audit", other: "Other"
};

export function StocktakeRow({ initialProduct }: { initialProduct: Product }) {
  const [product, setProduct] = useState(initialProduct);
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("routine_stocktake");
  const [notes, setNotes] = useState("");
  const [review, setReview] = useState<Count | null>(null);
  const [pending, setPending] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const inputClass = "mt-2 min-h-11 w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base outline-none focus:border-stone-700 focus:ring-2 focus:ring-stone-300";
  const counted = Number(quantity);
  const difference = quantity !== "" && Number.isSafeInteger(counted) && counted >= 0 ? counted - product.quantity : null;
  const prefix = `count-${product.sku}`;

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const result = stockAdjustmentSchema.safeParse({
      type: "count", operationId: crypto.randomUUID(), expectedVersion: product.version,
      countedQuantity: counted, reason, notes
    });
    if (!result.success || result.data.type !== "count") {
      setError("Enter a whole-unit count of zero or more and choose a reason.");
      return;
    }
    setReview(result.data);
  }

  async function refreshRow() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/products/${encodeURIComponent(product.sku)}`, { cache: "no-store" });
      if (response.status === 401) { window.location.replace("/login"); return; }
      if (!response.ok) throw new Error("Unable to refresh this row. Please try again.");
      const result = await response.json();
      setProduct(result.product);
      setQuantity("");
      setReason("routine_stocktake");
      setNotes("");
      setReview(null);
      setSaved(false);
      setNeedsRefresh(false);
      setUncertain(false);
    } catch {
      setError("Unable to refresh this row. Please try again.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function save() {
    if (!review || busy.current || needsRefresh) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("Unable to prepare the count.");
      const { csrfToken } = await csrfResponse.json();
      const response = await fetch(`/api/products/${encodeURIComponent(product.sku)}/movements`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify(review)
      });
      if (response.status === 401) { window.location.replace("/login"); return; }
      const result = await response.json();
      if (!response.ok) {
        if (response.status >= 500) throw new Error("Unable to confirm the count.");
        setError(result.error?.message ?? "Refresh this row and recount before saving.");
        setNeedsRefresh(true);
        return;
      }
      setProduct({ ...product, quantity: result.movement.afterQuantity, version: result.movement.expectedVersion + 1 });
      setSaved(true);
      setReview(null);
    } catch {
      setUncertain(true);
      setError("Unable to confirm the result. Retry this count to check whether it was saved.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return <article aria-label={`${product.sku} stocktake`} aria-busy={pending} className="rounded-xl border border-stone-300 bg-white/60 p-5 md:p-6">
    <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
      <div className="min-w-0">
        <h2 className="font-medium">{product.name}</h2>
        <Link href={`/inventory/${encodeURIComponent(product.sku)}`} className="mt-2 inline-block break-all font-mono text-xs text-stone-600 underline underline-offset-4">{product.sku}</Link>
        <p className="mt-3 text-sm text-stone-600">{product.colour} / {product.size}</p>
        <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
          <div><dt className="text-stone-500">Recorded</dt><dd className="mt-2 text-xl font-semibold tabular-nums">{product.quantity}</dd></div>
          <div><dt className="text-stone-500">Difference</dt><dd className="mt-2 text-xl font-semibold tabular-nums">{difference === null || saved ? "—" : `${difference > 0 ? "+" : ""}${difference}`}</dd></div>
        </dl>
      </div>
      <div>
        {!product.active ? <p className="text-sm text-stone-600">This product is archived and cannot be counted.</p>
          : saved ? <div>
            <p role="status" className="text-sm text-green-800">Count saved.</p>
            <Button variant="outline" className="mt-4" disabled={pending} onClick={refreshRow}>{pending ? "Refreshing…" : "Count again"}</Button>
          </div>
            : review ? <div>
              <h3 className="font-medium">Review count</h3>
              <p className="mt-3 text-xl font-semibold tabular-nums">{product.quantity} → {review.countedQuantity} units</p>
              <p className="mt-3 text-sm text-stone-600">{reasonLabels[review.reason]}</p>
              {review.notes && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-stone-600">{review.notes}</p>}
              <div className="mt-5 flex flex-wrap gap-3">
                {needsRefresh ? <Button disabled={pending} onClick={refreshRow}>{pending ? "Refreshing…" : "Refresh and recount"}</Button>
                  : <Button disabled={pending} onClick={save}>{pending ? "Saving…" : uncertain ? "Retry count" : "Confirm count"}</Button>}
                {!uncertain && !needsRefresh && <Button variant="outline" disabled={pending} onClick={() => setReview(null)}>Edit count</Button>}
              </div>
            </div>
              : <form onSubmit={prepare} aria-label={`Count ${product.sku}`}>
                <fieldset disabled={pending} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor={`${prefix}-quantity`} className="text-sm font-medium">Physical count</label>
                      <input id={`${prefix}-quantity`} type="number" min={0} step={1} max={Number.MAX_SAFE_INTEGER} required
                        value={quantity} onChange={event => setQuantity(event.target.value)} className={inputClass} />
                    </div>
                    <div>
                      <label htmlFor={`${prefix}-reason`} className="text-sm font-medium">Reason</label>
                      <select id={`${prefix}-reason`} value={reason} onChange={event => setReason(event.target.value)} className={inputClass}>
                        {countReasonSchema.options.map(value => <option key={value} value={value}>{reasonLabels[value]}</option>)}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor={`${prefix}-notes`} className="text-sm font-medium">Notes (optional)</label>
                    <textarea id={`${prefix}-notes`} rows={2} maxLength={500} value={notes}
                      onChange={event => setNotes(event.target.value)} className={inputClass} />
                  </div>
                  <Button type="submit">Review count</Button>
                </fieldset>
              </form>}
        {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
      </div>
    </div>
  </article>;
}
