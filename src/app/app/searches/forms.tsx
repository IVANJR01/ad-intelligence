"use client";

import { useActionState } from "react";
import { createKeywordAction, createSegmentAction } from "../ads/actions";
import { initialActionState } from "@/lib/action-state";
import { FormMessage, Input, Label, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function NewKeywordForm({ segments }: { segments: { id: string; name: string }[] }) {
  const [state, action] = useActionState(createKeywordAction, initialActionState);
  return (
    <form action={action} className="space-y-3">
      <FormMessage error={state.error} success={state.success} />
      <div>
        <Label htmlFor="term">Palavra-chave ou ID da página</Label>
        <Input id="term" name="term" required maxLength={100} placeholder="Ex.: laudo ergonômico" />
      </div>
      <div>
        <Label htmlFor="search_type">Tipo</Label>
        <Select id="search_type" name="search_type" className="mt-1 w-full" defaultValue="keyword">
          <option value="keyword">Palavra-chave</option>
          <option value="advertiser">Anunciante (ID da página)</option>
        </Select>
      </div>
      <div>
        <Label htmlFor="kw-segment">Segmento</Label>
        <Select id="kw-segment" name="segment_id" className="mt-1 w-full" defaultValue="">
          <option value="">Sem segmento</option>
          {segments.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </div>
      <SubmitButton className="w-full">Salvar pesquisa</SubmitButton>
    </form>
  );
}

export function NewSegmentForm() {
  const [state, action] = useActionState(createSegmentAction, initialActionState);
  return (
    <form action={action} className="space-y-3">
      <FormMessage error={state.error} success={state.success} />
      <div>
        <Label htmlFor="seg-name">Nome</Label>
        <Input id="seg-name" name="name" required maxLength={80} placeholder="Ex.: Clínicas de medicina do trabalho" />
      </div>
      <div>
        <Label htmlFor="seg-risk">Tipo</Label>
        <Select id="seg-risk" name="risk" className="mt-1 w-full" defaultValue="normal">
          <option value="normal">Normal</option>
          <option value="high">Alto risco (ofertas black)</option>
        </Select>
      </div>
      <SubmitButton variant="secondary" className="w-full">
        Criar segmento
      </SubmitButton>
    </form>
  );
}
