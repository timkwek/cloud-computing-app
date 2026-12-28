import { updateStaffSchema } from "@/lib/schemas/user";
import { ApiError, apiErrorResponse } from "@/server/api-errors";
import { requireUser } from "@/server/auth";
import { requireCsrf } from "@/server/csrf";
import { updateStaff } from "@/server/staff";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ username: string }> }
) {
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
    const input = updateStaffSchema.safeParse(body);
    if (!input.success) {
      throw new ApiError(400, "INVALID_ACCOUNT", "Provide a viewer or manager role or account status, and the current account version.");
    }
    const user = await updateStaff((await params).username, input.data);
    return Response.json({ user }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
