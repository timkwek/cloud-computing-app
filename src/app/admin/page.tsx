import { redirect } from "next/navigation";
import { Workspace } from "@/components/workspace";
import { getCurrentUser } from "@/server/auth";

export default async function Admin() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/inventory");

  return (
    <Workspace user={user}>
      <h1 className="text-3xl font-semibold tracking-tight">Administration</h1>
      <p className="mt-3 text-sm text-stone-600">Staff accounts and application access.</p>
    </Workspace>
  );
}
