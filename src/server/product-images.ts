import "server-only";
import { ApiError } from "./api-errors";
import { loadConfig } from "./config";
import { createLocalImageStorage, createS3ImageStorage, type ImageStorage, type StoredImage } from "./image-storage";
import { getProduct, setProductImage } from "./products";
import type { Product } from "../lib/schemas/product";

let s3Storage: ImageStorage | undefined;

export function productImageStorage(): ImageStorage {
  const config = loadConfig();
  if (config.dataMode === "local") return createLocalImageStorage();
  if (!s3Storage) {
    s3Storage = createS3ImageStorage(config.awsRegion, config.imageBucket ?? "");
  }
  return s3Storage;
}

function logUnusedImage(image: StoredImage) {
  console.error(JSON.stringify({
    timestamp: new Date().toISOString(),
    message: "Image cleanup needs review",
    key: image.key,
    versionId: image.versionId
  }));
}

export async function uploadProductImage(product: Product, data: Buffer): Promise<StoredImage> {
  if (!product.active) {
    throw new ApiError(409, "PRODUCT_ARCHIVED", "Restore the product before replacing its image.");
  }
  const storage = productImageStorage();
  const image = await storage.save(data);
  try {
    await setProductImage(product, image.key);
    return image;
  } catch (error) {
    // A lost database response does not prove that the write failed.
    let current;
    try {
      current = await getProduct(product.sku);
    } catch {
      logUnusedImage(image);
      throw error;
    }
    if (current?.imageKey === image.key) return image;
    try {
      await storage.remove(image);
    } catch {
      logUnusedImage(image);
    }
    throw error;
  }
}
