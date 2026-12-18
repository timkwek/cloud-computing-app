import "server-only";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { ApiError } from "./api-errors";
import { loadConfig } from "./config";
import { getSession } from "./session";

export async function getCsrfToken() {
  const session = await getSession();
  if (!session.csrfToken) {
    session.csrfToken = randomBytes(32).toString("hex");
    await session.save();
  }
  return session.csrfToken;
}

export async function requireCsrf(request: Request) {
  const origin = new URL(loadConfig().appOrigin).origin;
  if (request.headers.get("Origin") !== origin) {
    throw new ApiError(403, "CSRF_FAILED", "Request origin is not allowed.");
  }

  const session = await getSession();
  const token = request.headers.get("X-CSRF-Token") ?? "";
  if (!session.csrfToken || !/^[a-f0-9]{64}$/.test(token)
      || token.length !== session.csrfToken.length
      || !timingSafeEqual(Buffer.from(token), Buffer.from(session.csrfToken))) {
    throw new ApiError(403, "CSRF_FAILED", "Refresh the page and try again.");
  }
}
