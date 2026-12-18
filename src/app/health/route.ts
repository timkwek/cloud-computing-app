export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ status: "ok", service: "clout-inventory" }, { status: 200, headers: { "Cache-Control": "no-store" } });
}
