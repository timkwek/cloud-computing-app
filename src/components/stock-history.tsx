"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Movement } from "@/lib/schemas/movement";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});
const reasons: Record<string, string> = {
  supplier_delivery: "Supplier delivery", customer_return: "Customer return", opening_stock: "Opening stock",
  sale: "Sale", damage: "Damage", loss_theft: "Loss or theft", other: "Other",
  routine_stocktake: "Routine stocktake", discrepancy_correction: "Discrepancy correction", audit: "Audit"
};

export function StockHistory({ sku }: { sku: string }) {
  const [movements, setMovements] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/products/${encodeURIComponent(sku)}/movements`, {
          cache: "no-store", signal: controller.signal
        });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.error?.message ?? "Unable to load stock history.");
        if (!controller.signal.aborted) setMovements(result.movements);
      } catch (error) {
        if (!controller.signal.aborted) {
          setError(error instanceof TypeError ? "Unable to connect. Please try again."
            : error instanceof Error ? error.message : "Unable to load stock history.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [sku, attempt]);

  return <section aria-labelledby="stock-history-heading" aria-busy={loading} className="mt-10 border-t border-stone-300 pt-8">
    <h2 id="stock-history-heading" className="text-xl font-semibold">Stock history</h2>
    <p className="mt-2 text-sm text-stone-500">Newest first. Times shown in Kuala Lumpur.</p>
    {loading ? <p role="status" className="mt-6 text-sm text-stone-600">Loading stock history…</p>
      : error ? <div className="mt-6">
        <p role="alert" className="text-sm text-red-700">{error}</p>
        <Button variant="outline" className="mt-3" onClick={() => {
          setError("");
          setLoading(true);
          setAttempt(attempt + 1);
        }}>Try again</Button>
      </div>
      : movements.length === 0 ? <p className="mt-6 text-sm text-stone-600">No stock movements yet.</p>
        : <ol className="mt-4 divide-y divide-stone-200">
          {movements.map(movement => <li key={movement.operationId} className="grid gap-4 py-5 md:grid-cols-[1fr_1fr_1.2fr] md:gap-6">
            <div>
              <h3 className="text-sm font-medium">{movement.type === "receive" ? "Received" : movement.type === "issue" ? "Issued" : "Physical count"}</h3>
              <time dateTime={movement.createdAt} className="mt-2 block text-xs text-stone-500">{dateFormat.format(new Date(movement.createdAt))}</time>
            </div>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-stone-500">Change</dt>
                <dd className={`mt-2 font-medium tabular-nums ${movement.delta > 0 ? "text-green-800" : movement.delta < 0 ? "text-red-700" : "text-stone-600"}`}>
                  {movement.delta > 0 ? "+" : ""}{movement.delta}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Balance</dt>
                <dd className="mt-2 tabular-nums">{movement.beforeQuantity} → {movement.afterQuantity}</dd>
              </div>
            </dl>
            <div className="min-w-0 text-sm">
              <p>{reasons[movement.reason] ?? movement.reason}</p>
              <p className="mt-2 break-words text-xs text-stone-500">Recorded by {movement.actor}</p>
              {movement.type === "count" && <p className="mt-2 text-xs text-stone-600">Counted {movement.countedQuantity} {movement.countedQuantity === 1 ? "unit" : "units"}</p>}
              {movement.notes && <p className="mt-3 whitespace-pre-wrap break-words leading-6 text-stone-600">{movement.notes}</p>}
            </div>
          </li>)}
        </ol>}
  </section>;
}
