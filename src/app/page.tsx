import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 py-16">
      <p className="text-sm font-semibold uppercase tracking-wider text-primary">AD INTELLIGENCE</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
        Inteligência competitiva de anúncios, com evidências.
      </h1>
      <p className="mt-4 text-base text-muted">
        Registre anúncios observados na Biblioteca de Anúncios da Meta, acompanhe o histórico, descubra padrões e
        transforme o que o mercado está fazendo em decisões de marketing. Sem números inventados: tudo o que aparece
        aqui vem dos dados que você coletou.
      </p>
      <div className="mt-8 flex gap-3">
        <Link href="/signup" className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-white hover:bg-primary/90">
          Criar conta
        </Link>
        <Link href="/login" className="rounded-lg border border-border bg-white px-5 py-2.5 text-sm font-medium hover:bg-slate-50">
          Entrar
        </Link>
      </div>
    </main>
  );
}
