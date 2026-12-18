import { apiErrorResponse } from "@/server/api-errors";
import { requireUser } from "@/server/auth";
import { requireCsrf } from "@/server/csrf";
import { destroySession } from "@/server/session";

export async function POST(request: Request) {
  try {
    await requireCsrf(request);
    await requireUser();
    await destroySession();
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
