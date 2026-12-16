"use client";

import { useActionState } from "react";
import { signupAction } from "../actions";
import { initialActionState } from "@/lib/action-state";
import { FormMessage, Input, Label } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function SignupForm() {
  const [state, action] = useActionState(signupAction, initialActionState);
  if (state.success) return <FormMessage success={state.success} />;
  return (
    <form action={action} className="space-y-4">
      <FormMessage error={state.error} />
      <div>
        <Label htmlFor="fullName">Seu nome</Label>
        <Input id="fullName" name="fullName" autoComplete="name" required />
      </div>
      <div>
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div>
        <Label htmlFor="password">Senha</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
        <p className="mt-1 text-xs text-muted">Mínimo de 8 caracteres, com letras e números.</p>
      </div>
      <SubmitButton className="w-full" pendingText="Criando…">
        Criar conta
      </SubmitButton>
    </form>
  );
}
