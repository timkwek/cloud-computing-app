import { notFound, redirect } from "next/navigation";
import { Workspace } from "@/components/workspace";
import { ProductDetails } from "@/components/product-details";
import { skuSchema } from "@/lib/schemas/product";
import { getCurrentUser } from "@/server/auth";
import { getProduct } from "@/server/products";

export default async function ProductPage({ params }: { params: Promise<{ sku: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "admin") redirect("/admin");

  const sku = skuSchema.safeParse((await params).sku);
  if (!sku.success) notFound();
  const product = await getProduct(sku.data);
  if (!product) notFound();

  return (
    <Workspace user={user}>
      <ProductDetails key={product.sku} product={product} canUpload={user.role === "manager" && product.active} />
    </Workspace>
  );
}
