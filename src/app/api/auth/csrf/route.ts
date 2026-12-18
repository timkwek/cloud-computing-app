import { getCsrfToken } from "@/server/csrf";
import { apiErrorResponse } from "@/server/api-errors";

export async function GET() {
  try {
    return Response.json({ csrfToken: await getCsrfToken() }, {
      headers: { "Cache-Control": "no-store" }
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
