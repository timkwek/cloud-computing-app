import assert from "node:assert/strict";
import test from "node:test";
import { DeleteObjectCommand, GetObjectCommand, NoSuchKey, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createS3ImageStorage } from "../src/server/image-storage.ts";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
  "base64"
);

test("S3 uploads preserve image data and cleanup deletes the uploaded version", async (context) => {
  const calls = [];
  context.mock.method(S3Client.prototype, "send", async (command) => {
    calls.push(command);
    if (command instanceof PutObjectCommand) return { VersionId: "upload-version" };
    return {};
  });
  const storage = createS3ImageStorage("us-east-1", "clout-images");
  const image = await storage.save(png);
  assert.equal(image.versionId, "upload-version");
  assert.ok(image.key.endsWith(".png"));
  assert.deepEqual(calls[0].input, {
    Bucket: "clout-images", Key: image.key, Body: png, ContentType: "image/png", IfNoneMatch: "*"
  });
  await storage.remove(image);
  assert.ok(calls[1] instanceof DeleteObjectCommand);
  assert.deepEqual(calls[1].input, {
    Bucket: "clout-images", Key: image.key, VersionId: "upload-version"
  });
});

test("S3 reads use the requested bucket and key", async (context) => {
  context.mock.method(S3Client.prototype, "send", async (command) => {
    assert.ok(command instanceof GetObjectCommand);
    assert.deepEqual(command.input, { Bucket: "clout-images", Key: "photo.png" });
    return { Body: { transformToByteArray: async () => png } };
  });
  const storage = createS3ImageStorage("us-east-1", "clout-images");
  assert.deepEqual(await storage.read("photo.png"), { data: png, contentType: "image/png" });
});

test("S3 cleanup uses the null version when the upload returns no version ID", async (context) => {
  let deletedVersion;
  context.mock.method(S3Client.prototype, "send", async (command) => {
    if (command instanceof DeleteObjectCommand) {
      deletedVersion = command.input.VersionId;
    }
    return {};
  });
  const storage = createS3ImageStorage("us-east-1", "clout-images");
  const image = await storage.save(png);
  assert.equal(image.versionId, "null");
  await storage.remove(image);
  assert.equal(deletedVersion, "null");
});

test("missing S3 images return null and configuration or access errors remain errors", async (context) => {
  assert.throws(() => createS3ImageStorage("us-east-1", " "), /IMAGE_BUCKET/);
  const storage = createS3ImageStorage("us-east-1", "clout-images");
  const send = context.mock.method(S3Client.prototype, "send", async () => {
    throw new NoSuchKey({ message: "Missing image", $metadata: {} });
  });
  assert.equal(await storage.read("missing.png"), null);
  send.mock.mockImplementation(async () => { throw new Error("Access denied"); });
  await assert.rejects(storage.read("private.png"), /Access denied/);
  await assert.rejects(storage.remove({ key: "private.png" }), /version ID/);
});
