"use client";

import { useActionState } from "react";
import { createWorkspaceAction } from "../actions";
import { initialActionState } from "@/lib/action-state";
import { FormMessage, Input, Label } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function CreateWorkspaceForm() {
  const [state, action] = useActionState(createWorkspaceAction, initialActionState);
  return (
    <form action={action} className="space-y-4">
      <FormMessage error={state.error} />
      <div>
        <Label htmlFor="name">Nome da empresa ou equipe</Label>
        <Input id="name" name="name" placeholder="Ex.: Minha Empresa SST" required minLength={2} maxLength={80} />
      </div>
      <SubmitButton className="w-full" pendingText="Criando…">
        Criar workspace
      </SubmitButton>
    </form>
  );
}
