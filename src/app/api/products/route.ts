import { apiErrorResponse } from "@/server/api-errors";
import { requireUser } from "@/server/auth";
import { listActiveProducts } from "@/server/products";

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
