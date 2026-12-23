import { redirect } from "next/navigation";
import { Workspace } from "@/components/workspace";
import { StocktakeScreen } from "@/components/stocktake-screen";
import { getCurrentUser } from "@/server/auth";

export default async function StocktakePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "manager") redirect(user.role === "admin" ? "/admin" : "/inventory");

  return <Workspace user={user}><StocktakeScreen /></Workspace>;
}
