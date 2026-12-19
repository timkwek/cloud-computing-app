import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { getCurrentUser } from "@/server/auth";

export default async function Login() {
  const user = await getCurrentUser();
  if (user) redirect(user.role === "admin" ? "/admin" : "/inventory");

  return (
    <main className="flex min-h-screen flex-col px-6">
      <header className="flex items-center justify-between border-b border-stone-300/70 py-6 md:mx-6">
        <span className="font-[family-name:var(--font-geist-pixel-square)] text-2xl">CLOUT</span>
        <span className="text-sm text-stone-500">Inventory</span>
      </header>
      <section className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-16">
        <h1 className="text-3xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-3 text-sm leading-6 text-stone-600">Use your staff account to open your workspace.</p>
        <LoginForm />
      </section>
      <footer className="pb-6 text-center text-xs text-stone-500">CLOUT · Staff workspace</footer>
    </main>
  );
}
