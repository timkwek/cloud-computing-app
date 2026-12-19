import { redirect } from "next/navigation";
import { Workspace } from "@/components/workspace";
import { getCurrentUser } from "@/server/auth";
import { InventoryCatalogue } from "@/components/inventory-catalogue";

export default async function Inventory() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "admin") redirect("/admin");

  return (
    <Workspace user={user}>
      <InventoryCatalogue canCreate={user.role === "manager"} />
    </Workspace>
  );
}
