import { createProductSchema } from "@/lib/schemas/product";
import { ApiError, apiErrorResponse } from "@/server/api-errors";
import { requireUser } from "@/server/auth";
import { requireCsrf } from "@/server/csrf";
import { createProduct, listActiveProducts } from "@/server/products";

export async function GET() {
  try {
    await requireUser(["viewer", "manager"]);
    return Response.json({ products: await listActiveProducts() }, {
      headers: { "Cache-Control": "no-store" }
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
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
    const input = createProductSchema.safeParse(body);
    if (!input.success) {
      throw new ApiError(400, "INVALID_PRODUCT", "Enter valid product details.");
    }

    const product = await createProduct(input.data);
    return Response.json({ product }, {
      status: 201,
      headers: { "Cache-Control": "no-store" }
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
