import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-lg font-semibold">Página não encontrada</h1>
      <Link href="/app" className="text-sm text-primary hover:underline">
        Voltar ao painel
      </Link>
    </main>
  );
}
