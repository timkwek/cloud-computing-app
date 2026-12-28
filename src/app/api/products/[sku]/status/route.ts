import { productStatusSchema } from "@/lib/schemas/product";
import { ApiError, apiErrorResponse } from "@/server/api-errors";
import { requireUser } from "@/server/auth";
import { requireCsrf } from "@/server/csrf";
import { setProductStatus } from "@/server/products";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ sku: string }> }
) {
  try {
    await requireUser(["manager"]);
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
    const input = productStatusSchema.safeParse(body);
    if (!input.success) {
      throw new ApiError(400, "INVALID_STATUS", "Provide a status and current product version.");
    }
    const product = await setProductStatus((await params).sku, input.data);
    return Response.json({ product }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
