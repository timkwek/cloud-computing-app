import { stockAdjustmentSchema } from "@/lib/schemas/movement";
import { ApiError, apiErrorResponse } from "@/server/api-errors";
import { requireUser } from "@/server/auth";
import { requireCsrf } from "@/server/csrf";
import { getProduct } from "@/server/products";
import { adjustStock, listStockMovements } from "@/server/stock";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ sku: string }> }
) {
  try {
    await requireUser(["viewer", "manager"]);
    const product = await getProduct((await params).sku);
    if (!product) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    const movements = await listStockMovements(product.sku);
    return Response.json({ movements }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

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
