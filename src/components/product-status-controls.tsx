"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { Product } from "@/lib/schemas/product";

export function ProductStatusControls({ product, disabled }: { product: Product; disabled: boolean }) {
  const router = useRouter();
  const [review, setReview] = useState<{ active: boolean; expectedVersion: number } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const busy = useRef(false);
  const action = product.active ? "Archive" : "Restore";

  async function save() {
    if (!review || busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const csrf = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (!csrf.ok) throw new Error();
      const { csrfToken } = await csrf.json();
      const response = await fetch(`/api/products/${encodeURIComponent(product.sku)}/status`, {
        method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify(review)
      });
      if (response.status === 401) { window.location.replace("/login"); return; }
      const result = await response.json();
      if (!response.ok) {
        setError(result.error?.message ?? "Unable to change the product status. Refresh and try again.");
        return;
      }
      setMessage(result.product.active ? "Product restored." : "Product archived. Stock history is retained.");
      setReview(null);
      router.refresh();
    } catch {
      setError("Unable to confirm the update. Refresh the product before trying again.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return <div className="mt-6 rounded-xl border border-stone-300 p-5" aria-busy={pending}>
    <h2 className="text-sm font-medium">Product status</h2>
    <p className="mt-2 text-sm text-stone-600">{product.active
      ? "Archive this variant when its stock reaches zero. Its details and history remain available."
      : "Restore this variant to record stock changes again."}</p>
    {review ? <div role="group" aria-label="Confirm product status change" className="mt-4">
      <p className="text-sm">{review.active ? "Restore" : "Archive"} this product variant?</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button disabled={pending || Boolean(error)} onClick={save}>{pending ? "Saving…" : review.active ? "Confirm restore" : "Confirm archive"}</Button>
        <Button variant="outline" disabled={pending} onClick={() => setReview(null)}>Cancel</Button>
      </div>
    </div> : <Button variant="outline" className="mt-4" disabled={disabled || pending || Boolean(error) || (product.active && product.quantity !== 0)} onClick={() => {
      setMessage("");
      setReview({ active: !product.active, expectedVersion: product.version });
    }}>{action} product</Button>}
    {error && <div className="mt-4">
      <p role="alert" className="text-sm text-red-700">{error}</p>
      <Button variant="outline" className="mt-3" onClick={() => window.location.reload()}>Refresh product</Button>
    </div>}
    {message && <p role="status" className="mt-4 text-sm text-green-800">{message}</p>}
  </div>;
}
