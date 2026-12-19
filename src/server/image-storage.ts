import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileTypeFromBuffer } from "file-type";

export const maxImageBytes = 2 * 1024 * 1024;

export type StoredImage = {
  key: string;
  versionId?: string;
};

export type ImageData = {
  data: Buffer;
  contentType: "image/jpeg" | "image/png";
};

export interface ImageStorage {
  save(data: Buffer): Promise<StoredImage>;
  read(key: string): Promise<ImageData | null>;
  remove(image: StoredImage): Promise<void>;
}

export class ImageValidationError extends Error {}

export async function validateImage(data: Buffer) {
  if (data.length > maxImageBytes) {
    throw new ImageValidationError("Images must be 2 MiB or smaller.");
  }
  if (data.length === 0) {
    throw new ImageValidationError("Choose a JPEG or PNG image.");
  }

  let format;
  try {
    format = await fileTypeFromBuffer(data);
  } catch {
    throw new ImageValidationError("Choose a JPEG or PNG image.");
  }
  if (format?.mime === "image/jpeg") return { extension: "jpg", contentType: "image/jpeg" } as const;
  if (format?.mime === "image/png") return { extension: "png", contentType: "image/png" } as const;
  throw new ImageValidationError("Choose a JPEG or PNG image.");
}

export function createLocalImageStorage(directory = resolve("uploads")): ImageStorage {
  function imagePath(key: string) {
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.(jpg|png)$/.test(key)) {
      throw new Error("Invalid image key.");
    }
    return join(directory, key);
  }

  return {
    async save(data) {
      const format = await validateImage(data);
      const key = `${randomUUID()}.${format.extension}`;
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await writeFile(imagePath(key), data, { flag: "wx", mode: 0o600 });
      return { key };
    },

    async read(key) {
      const path = imagePath(key);
      try {
        const data = await readFile(path);
        return { data, contentType: key.endsWith(".png") ? "image/png" : "image/jpeg" };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },

    async remove(image) {
      const path = imagePath(image.key);
      try {
        await unlink(path);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
  };
}
