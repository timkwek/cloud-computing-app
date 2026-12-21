import { stockAdjustmentSchema } from "@/lib/schemas/movement";
import { ApiError, apiErrorResponse } from "@/server/api-errors";
import { requireUser } from "@/server/auth";
import { requireCsrf } from "@/server/csrf";
import { adjustStock } from "@/server/stock";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ sku: string }> }
) {
  try {
    const user = await requireUser(["manager"]);
    await requireCsrf(request);
    if (request.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json") {
      throw new ApiError(400, "INVALID_REQUEST", "Send a JSON request.");
    }

    let body;
    try {
      body = await request.json();
    } catch {
      throw new ApiError(400, "INVALID_REQUEST", "Send a valid JSON request.");
    }
    const input = stockAdjustmentSchema.safeParse(body);
    if (!input.success) {
      throw new ApiError(400, "INVALID_MOVEMENT", "Enter valid stock adjustment details.");
    }

    const { sku } = await params;
    const movement = await adjustStock(sku, input.data, user.username);
    return Response.json({ movement }, {
      status: 201,
      headers: { "Cache-Control": "no-store" }
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
