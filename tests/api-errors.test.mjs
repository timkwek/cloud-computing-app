import assert from "node:assert/strict";
import test from "node:test";
import { ApiError, apiErrorResponse } from "../src/server/api-errors.ts";

test("API errors include the status, message and matching request ID", async () => {
  const response = apiErrorResponse(new ApiError(401, "UNAUTHENTICATED", "Please sign in to continue."));
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.error.code, "UNAUTHENTICATED");
  assert.equal(body.error.message, "Please sign in to continue.");
  assert.equal(body.error.requestId, response.headers.get("X-Request-ID"));
  assert.equal(response.headers.get("Cache-Control"), "no-store");
});

test("unexpected errors do not expose internal details", async (context) => {
  const log = context.mock.method(console, "error", () => {});
  const response = apiErrorResponse(new Error("Private database details"));
  const body = await response.json();

  assert.equal(response.status, 500);
  assert.equal(body.error.code, "INTERNAL_ERROR");
  assert.equal(JSON.stringify(body).includes("Private database details"), false);
  assert.equal(JSON.parse(log.mock.calls[0].arguments[0]).requestId, body.error.requestId);
});
