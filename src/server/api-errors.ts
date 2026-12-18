import { randomUUID } from "node:crypto";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function apiErrorResponse(error: unknown): Response {
  const requestId = randomUUID();
  let status = 500;
  let code = "INTERNAL_ERROR";
  let message = "Something went wrong. Please try again.";

  if (error instanceof ApiError) {
    status = error.status;
    code = error.code;
    message = error.message;
  } else {
    console.error(JSON.stringify({
      timestamp: new Date().toISOString(),
      requestId,
      message: "Unhandled API error"
    }));
  }

  return Response.json({ error: { code, message, requestId } }, {
    status,
    headers: { "Cache-Control": "no-store", "X-Request-ID": requestId }
  });
}
