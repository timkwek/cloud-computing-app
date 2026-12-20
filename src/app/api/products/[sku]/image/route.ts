import { ApiError, apiErrorResponse } from "@/server/api-errors";
import { requireUser } from "@/server/auth";
import { requireCsrf } from "@/server/csrf";
import { ImageValidationError, maxImageBytes } from "@/server/image-storage";
import { productImageStorage, uploadProductImage } from "@/server/product-images";
import { getProduct } from "@/server/products";

type Context = { params: Promise<{ sku: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    await requireUser(["viewer", "manager"]);
    const product = await getProduct((await params).sku);
    if (!product) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    if (!product.imageKey) throw new ApiError(404, "IMAGE_NOT_FOUND", "No product image is available.");
    const image = await productImageStorage().read(product.imageKey);
    if (!image) throw new ApiError(404, "IMAGE_NOT_FOUND", "No product image is available.");
    return new Response(new Uint8Array(image.data), {
      headers: {
        "Content-Type": image.contentType,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    await requireUser(["manager"]);
    await requireCsrf(request);
    const product = await getProduct((await params).sku);
    if (!product) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    if (!request.headers.get("Content-Type")?.startsWith("multipart/form-data")) {
      throw new ApiError(400, "INVALID_REQUEST", "Send the image as multipart form data.");
    }
    let form;
    try {
      form = await request.formData();
    } catch {
      throw new ApiError(400, "INVALID_REQUEST", "Send valid multipart form data.");
    }
    const file = form.get("image");
    if (!(file instanceof File)) {
      throw new ApiError(400, "INVALID_IMAGE", "Choose a JPEG or PNG image.");
    }
    if (file.size > maxImageBytes) {
      throw new ApiError(413, "IMAGE_TOO_LARGE", "Images must be 2 MiB or smaller.");
    }
    const image = await uploadProductImage(product, Buffer.from(await file.arrayBuffer()));
    return Response.json({ imageKey: image.key }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ImageValidationError) {
      return apiErrorResponse(new ApiError(400, "INVALID_IMAGE", error.message));
    }
    return apiErrorResponse(error);
  }
}
