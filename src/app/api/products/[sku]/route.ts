import { updateProductSchema } from "@/lib/schemas/product";
import { ApiError, apiErrorResponse } from "@/server/api-errors";
import { requireUser } from "@/server/auth";
import { requireCsrf } from "@/server/csrf";
import { getProduct, updateProduct } from "@/server/products";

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
    const input = updateProductSchema.safeParse(body);
    if (!input.success) throw new ApiError(400, "INVALID_PRODUCT", "Enter valid product details.");
    const product = await updateProduct((await params).sku, input.data);
    return Response.json({ product }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
