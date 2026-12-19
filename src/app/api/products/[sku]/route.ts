import { ApiError, apiErrorResponse } from "@/server/api-errors";
import { requireUser } from "@/server/auth";
import { getProduct } from "@/server/products";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ sku: string }> }
) {
  try {
    await requireUser(["viewer", "manager"]);
    const { sku } = await params;
    const product = await getProduct(sku);
    if (!product) {
      throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    }
    return Response.json({ product }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
