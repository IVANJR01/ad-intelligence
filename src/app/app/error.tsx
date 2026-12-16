"use client";

import { Button } from "@/components/ui";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-lg font-semibold">Algo deu errado</h1>
      <p className="max-w-md text-sm text-muted">
        {error.message || "Erro inesperado."} {error.digest ? `(código ${error.digest})` : null}
      </p>
      <Button onClick={reset}>Tentar novamente</Button>
    </main>
  );
}
