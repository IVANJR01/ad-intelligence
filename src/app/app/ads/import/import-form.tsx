"use client";

import { useActionState } from "react";
import { importCsvAction, type ImportState } from "../actions";
import { FormMessage, Input, Label, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function ImportForm({ segments }: { segments: { id: string; name: string }[] }) {
  const [state, action] = useActionState<ImportState, FormData>(importCsvAction, {});
  return (
    <form action={action} className="space-y-4">
      <FormMessage error={state.error} success={state.success} />
      {state.report?.errors.length ? (
        <div className="max-h-48 overflow-auto rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          <p className="mb-1 font-semibold">{state.report.errors.length} linha(s) com problema:</p>
          <ul className="list-disc pl-4">{state.report.errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      ) : null}
      <div>
        <Label htmlFor="file">Arquivo CSV</Label>
        <Input id="file" name="file" type="file" accept=".csv,text/csv" required />
      </div>
      <div>
        <Label htmlFor="segment_id">Segmento padrão (para linhas sem segmento)</Label>
        <Select id="segment_id" name="segment_id" className="mt-1 w-full" defaultValue="">
          <option value="">Sem segmento</option>
          {segments.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
      </div>
      <SubmitButton pendingText="Importando…">Importar</SubmitButton>
    </form>
  );
}
