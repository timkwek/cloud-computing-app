"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { issueReasonSchema, receiveReasonSchema, stockAdjustmentSchema, type StockAdjustment } from "@/lib/schemas/movement";
import type { Product } from "@/lib/schemas/product";

type Adjustment = Exclude<StockAdjustment, { type: "count" }>;
const reasonLabels: Record<string, string> = {
  supplier_delivery: "Supplier delivery", customer_return: "Customer return", opening_stock: "Opening stock",
  sale: "Sale", damage: "Damage", loss_theft: "Loss or theft", other: "Other"
};

export function StockAdjustmentForm({ product }: { product: Product }) {
  const router = useRouter();
  const [type, setType] = useState<"receive" | "issue" | null>(null);
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [review, setReview] = useState<{ request: Adjustment; before: number } | null>(null);
  const [pending, setPending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [uncertain, setUncertain] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const busy = useRef(false);
  const inputClass = "mt-2 min-h-11 w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base outline-none focus:border-stone-700 focus:ring-2 focus:ring-stone-300";

  function open(operation: "receive" | "issue") {
    setType(operation);
    setQuantity("");
    setReason(operation === "receive" ? "supplier_delivery" : "sale");
    setNotes("");
    setReview(null);
    setError("");
    setMessage("");
    setUncertain(false);
    setNeedsRefresh(false);
  }

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const result = stockAdjustmentSchema.safeParse({
      operationId: crypto.randomUUID(), expectedVersion: product.version,
      type, quantity: Number(quantity), reason, notes
    });
    if (!result.success || result.data.type === "count") {
      setError("Enter a positive whole-unit quantity and choose a reason.");
      return;
    }
    const after = product.quantity + (result.data.type === "receive" ? result.data.quantity : -result.data.quantity);
    if (after < 0 || !Number.isSafeInteger(after)) {
      setError(after < 0 ? "There is not enough stock for this issue." : "The resulting quantity is too large.");
      return;
    }
    setReview({ request: result.data, before: product.quantity });
  }

  async function save() {
    if (!review || busy.current || needsRefresh) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("Unable to prepare the adjustment.");
      const { csrfToken } = await csrfResponse.json();
      const response = await fetch(`/api/products/${encodeURIComponent(product.sku)}/movements`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify(review.request)
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const result = await response.json();
      if (!response.ok) {
        if (response.status >= 500) throw new Error("Unable to confirm the adjustment.");
        setError(result.error?.message ?? "Unable to save the adjustment. Refresh and try again.");
        setNeedsRefresh(true);
        return;
      }
      setMessage(review.request.type === "receive" ? "Stock received." : "Stock issued.");
      setType(null);
      setReview(null);
      startRefresh(() => router.refresh());
    } catch {
      setUncertain(true);
      setError("Unable to confirm the result. Retry this adjustment to check whether it was saved.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  if (!type) return <div className="mt-5">
    <div className="flex flex-wrap gap-3">
      <Button disabled={refreshing} onClick={() => open("receive")}>Receive stock</Button>
      <Button disabled={refreshing} variant="outline" onClick={() => open("issue")}>Issue stock</Button>
    </div>
    {message && <p role="status" className="mt-3 text-sm text-green-800">{message}</p>}
  </div>;

  const reasons = type === "receive" ? receiveReasonSchema.options : issueReasonSchema.options;
  return <div className="mt-5 rounded-xl border border-stone-300 bg-white/60 p-5" aria-busy={pending}>
    <h2 className="text-lg font-semibold">{type === "receive" ? "Receive stock" : "Issue stock"}</h2>
    {review ? <div>
      <p className="mt-3 text-sm text-stone-600">{review.request.type === "receive" ? "Receive" : "Issue"} {review.request.quantity} {review.request.quantity === 1 ? "unit" : "units"} · {reasonLabels[review.request.reason]}</p>
      <p className="mt-4 text-2xl font-semibold tabular-nums" aria-label="Proposed stock balance">
        {review.before} → {review.before + (review.request.type === "receive" ? review.request.quantity : -review.request.quantity)} units
      </p>
      {review.request.notes && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-stone-600">{review.request.notes}</p>}
      <p className="mt-3 text-sm text-stone-600">Check the quantity before confirming.</p>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      <div className="mt-5 flex flex-wrap gap-3">
        {needsRefresh ? <Button onClick={() => window.location.reload()}>Refresh stock</Button>
          : <Button disabled={pending} onClick={save}>{pending ? "Saving…" : uncertain ? "Retry adjustment" : "Confirm adjustment"}</Button>}
        {!uncertain && !needsRefresh && <Button disabled={pending} variant="outline" onClick={() => {
          setReview(null);
          setError("");
        }}>Edit details</Button>}
      </div>
    </div> : <form onSubmit={prepare} aria-label="Stock adjustment" className="mt-5 space-y-4">
      <div>
        <label htmlFor="stock-quantity" className="text-sm font-medium">Quantity</label>
        <input id="stock-quantity" type="number" min={1} step={1} max={Number.MAX_SAFE_INTEGER} required
          value={quantity} onChange={event => setQuantity(event.target.value)} className={inputClass} />
      </div>
      <div>
        <label htmlFor="stock-reason" className="text-sm font-medium">Reason</label>
        <select id="stock-reason" value={reason} onChange={event => setReason(event.target.value)} className={inputClass}>
          {reasons.map(value => <option key={value} value={value}>{reasonLabels[value]}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="stock-notes" className="text-sm font-medium">Notes (optional)</label>
        <textarea id="stock-notes" rows={2} maxLength={500} value={notes}
          onChange={event => setNotes(event.target.value)} className={inputClass} />
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit">Review adjustment</Button>
        <Button type="button" variant="outline" onClick={() => setType(null)}>Cancel</Button>
      </div>
    </form>}
  </div>;
}
