"use client";

import { useActionState } from "react";
import { registerAdAction } from "../actions";
import { initialActionState } from "@/lib/action-state";
import { FORMAT_LABELS, FORMATS, PLATFORM_LABELS, PLATFORMS } from "@/lib/ad-input";
import { FormMessage, Input, Label, Select } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

const textarea =
  "mt-1 block w-full rounded-lg border border-border bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

export function AdForm({
  segments,
  keywords,
  defaultSegment,
  defaultKeyword,
}: {
  segments: { id: string; name: string }[];
  keywords: { id: string; term: string }[];
  defaultSegment: string;
  defaultKeyword: string;
}) {
  const [state, action] = useActionState(registerAdAction, initialActionState);
  return (
    <form action={action} className="space-y-5">
      <FormMessage error={state.error} />

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold">Anúncio</legend>
        <div className="sm:col-span-2">
          <Label htmlFor="ad_ref">Link do anúncio na Biblioteca (ou ID)</Label>
          <Input id="ad_ref" name="ad_ref" placeholder="https://www.facebook.com/ads/library/?id=…" />
          <p className="mt-1 text-xs text-muted">Recomendado: com o ID, o sistema identifica duplicados com certeza.</p>
        </div>
        <div>
          <Label htmlFor="advertiser_name">Anunciante *</Label>
          <Input id="advertiser_name" name="advertiser_name" required maxLength={200} />
        </div>
        <div>
          <Label htmlFor="advertiser_ref">Link ou ID da página do anunciante</Label>
          <Input id="advertiser_ref" name="advertiser_ref" placeholder="…?view_all_page_id=…" />
        </div>
        <div>
          <Label htmlFor="segment_id">Segmento</Label>
          <Select id="segment_id" name="segment_id" defaultValue={defaultSegment} className="mt-1 w-full">
            <option value="">Sem segmento</option>
            {segments.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="keyword_id">Encontrado pela pesquisa</Label>
          <Select id="keyword_id" name="keyword_id" defaultValue={defaultKeyword} className="mt-1 w-full">
            <option value="">—</option>
            {keywords.map((k) => <option key={k.id} value={k.id}>{k.term}</option>)}
          </Select>
        </div>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold">Criativo</legend>
        <div className="sm:col-span-2">
          <Label htmlFor="body">Texto principal</Label>
          <textarea id="body" name="body" rows={5} maxLength={10000} className={textarea} />
        </div>
        <div>
          <Label htmlFor="headline">Título</Label>
          <Input id="headline" name="headline" maxLength={500} />
        </div>
        <div>
          <Label htmlFor="cta">Botão (CTA)</Label>
          <Input id="cta" name="cta" maxLength={100} placeholder="Ex.: Saiba mais" />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="landing_url">Link de destino</Label>
          <Input id="landing_url" name="landing_url" type="url" placeholder="https://" />
        </div>
        <div>
          <Label htmlFor="format">Formato</Label>
          <Select id="format" name="format" defaultValue="unknown" className="mt-1 w-full">
            {FORMATS.map((f) => <option key={f} value={f}>{FORMAT_LABELS[f]}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="media">Print ou imagem do criativo (até 4 MB)</Label>
          <Input id="media" name="media" type="file" accept="image/jpeg,image/png,image/webp,image/gif" />
        </div>
        <div className="sm:col-span-2">
          <span className="block text-sm font-medium">Plataformas</span>
          <div className="mt-2 flex flex-wrap gap-4">
            {PLATFORMS.map((p) => (
              <label key={p} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="platforms" value={p} defaultChecked={p === "facebook" || p === "instagram"} />
                {PLATFORM_LABELS[p]}
              </label>
            ))}
          </div>
        </div>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold">Datas e notas</legend>
        <div>
          <Label htmlFor="meta_start_date">Início da veiculação (mostrado pela Meta)</Label>
          <Input id="meta_start_date" name="meta_start_date" type="date" />
        </div>
        <div>
          <Label htmlFor="observed_at">Data da observação</Label>
          <Input id="observed_at" name="observed_at" type="date" />
          <p className="mt-1 text-xs text-muted">Vazio = agora.</p>
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="notes">Observações</Label>
          <textarea id="notes" name="notes" rows={2} maxLength={2000} className={textarea} />
        </div>
      </fieldset>

      <SubmitButton pendingText="Registrando…">Registrar anúncio</SubmitButton>
    </form>
  );
}
