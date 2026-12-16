"use client";

import { useActionState } from "react";
import { loginAction } from "../actions";
import { initialActionState } from "@/lib/action-state";
import { FormMessage, Input, Label } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function LoginForm({ next, linkError }: { next?: string; linkError?: boolean }) {
  const [state, action] = useActionState(loginAction, initialActionState);
  return (
    <form action={action} className="space-y-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {linkError && !state.error ? <FormMessage error="Link inválido ou expirado. Entre com seu e-mail e senha." /> : null}
      <FormMessage error={state.error} />
      <div>
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div>
        <Label htmlFor="password">Senha</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <SubmitButton className="w-full" pendingText="Entrando…">
        Entrar
      </SubmitButton>
    </form>
  );
}
