import { createStaffSchema } from "@/lib/schemas/user";
import { ApiError, apiErrorResponse } from "@/server/api-errors";
import { requireUser } from "@/server/auth";
import { requireCsrf } from "@/server/csrf";
import { createStaff, listStaff } from "@/server/staff";

export async function GET() {
  try {
    await requireUser(["admin"]);
    return Response.json({ users: await listStaff() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireUser(["admin"]);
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
    const input = createStaffSchema.safeParse(body);
    if (!input.success) {
      throw new ApiError(400, "INVALID_ACCOUNT", "Enter a valid username, viewer or manager role and password of at least 8 characters.");
    }
    const user = await createStaff(input.data);
    return Response.json({ user }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
