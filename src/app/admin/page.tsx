import { redirect } from "next/navigation";
import { Workspace } from "@/components/workspace";
import { StaffManagement } from "@/components/staff-management";
import { getCurrentUser } from "@/server/auth";

export default async function Admin() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/inventory");

  return (
    <Workspace user={user}>
      <StaffManagement />
    </Workspace>
  );
}
