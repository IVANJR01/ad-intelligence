"use client";

import { useActionState } from "react";
import { observeAdAction } from "../actions";
import { initialActionState } from "@/lib/action-state";
import { FormMessage, Input, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function ObserveForm({ adId }: { adId: string }) {
  const [state, action] = useActionState(observeAdAction, initialActionState);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="adId" value={adId} />
      <FormMessage error={state.error} success={state.success} />
      <Select name="status" defaultValue="active" className="w-full" aria-label="Status">
        <option value="active">Continua ativo</option>
        <option value="not_found">Não encontrado na busca</option>
        <option value="inactive">Biblioteca mostra como inativo</option>
      </Select>
      <Input name="notes" placeholder="Observação (opcional)" maxLength={2000} />
      <SubmitButton variant="secondary" className="w-full" pendingText="Salvando…">Registrar observação</SubmitButton>
    </form>
  );
}
