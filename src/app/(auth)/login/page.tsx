import Link from "next/link";
import { Card } from "@/components/ui";
import { LoginForm } from "./login-form";

export const metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  return (
    <Card>
      <h1 className="mb-6 text-xl font-semibold">Entrar</h1>
      <LoginForm next={next} linkError={params.erro === "link"} />
      <p className="mt-6 text-center text-sm text-muted">
        Não tem conta?{" "}
        <Link href="/signup" className="font-medium text-primary hover:underline">
          Criar conta
        </Link>
      </p>
    </Card>
  );
}
