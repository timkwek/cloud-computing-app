import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createLocalImageStorage, ImageValidationError, maxImageBytes, validateImage
} from "../src/server/image-storage.ts";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
  "base64"
);

test("local images get unique keys and can be read and removed", async () => {
  const directory = await mkdtemp(join(tmpdir(), "clout-images-"));
  const storage = createLocalImageStorage(directory);
  try {
    const first = await storage.save(png);
    const second = await storage.save(png);
    assert.notEqual(first.key, second.key);
    assert.ok(first.key.endsWith(".png"));
    assert.deepEqual(await storage.read(first.key), { data: png, contentType: "image/png" });
    await storage.remove(first);
    await storage.remove(first);
    assert.equal(await storage.read(first.key), null);
    await assert.rejects(storage.read("../outside.png"), /Invalid image key/);
    await assert.rejects(storage.remove({ key: "../outside.png" }), /Invalid image key/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("image validation rejects empty, unsupported, truncated and oversized input", async () => {
  for (const data of [
    Buffer.alloc(0),
    Buffer.from("This is not an image."),
    Buffer.from("GIF89a"),
    png.subarray(0, 8),
    Buffer.alloc(maxImageBytes + 1)
  ]) {
    await assert.rejects(validateImage(data), ImageValidationError);
  }
});
