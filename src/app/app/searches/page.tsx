import Link from "next/link";
import { requireWorkspace } from "@/lib/workspaces";
import { listKeywords, listSegments } from "@/lib/ads";
import { adLibrarySearchUrl } from "@/lib/ad-library";
import { hasMinRole } from "@/lib/validation";
import { Topbar } from "@/components/topbar";
import { Card } from "@/components/ui";
import { deleteKeywordAction } from "../ads/actions";
import { NewKeywordForm, NewSegmentForm } from "./forms";

export const metadata = { title: "Pesquisas" };

export default async function SearchesPage() {
  const ctx = await requireWorkspace();
  const [segments, keywords] = await Promise.all([listSegments(ctx.active.id), listKeywords(ctx.active.id)]);
  const canEdit = hasMinRole(ctx.active.role, "analyst");
  const bySegment = new Map<string | null, typeof keywords>();
  keywords.forEach((k) => bySegment.set(k.segment_id, [...(bySegment.get(k.segment_id) ?? []), k]));
  const groups = [
    ...segments.map((s) => ({ segment: s, items: bySegment.get(s.id) ?? [] })),
    { segment: null, items: bySegment.get(null) ?? [] },
  ].filter((g) => g.segment || g.items.length);

  return (
    <>
      <Topbar ctx={ctx} title="Pesquisas" />
      <main className="grid gap-6 p-6 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card className="bg-blue-50/50">
            <h2 className="text-sm font-semibold">Como coletar</h2>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted">
              <li>Clique em uma pesquisa: ela abre a Biblioteca de Anúncios da Meta (Brasil, ativos, todos os anúncios).</li>
              <li>Ao achar um anúncio relevante, copie o link dele (botão &quot;Ver detalhes do anúncio&quot;).</li>
              <li>Clique em &quot;Registrar&quot; e cole o link, o texto e, se quiser, um print.</li>
            </ol>
          </Card>
          {groups.map(({ segment, items }) => (
            <Card key={segment?.id ?? "sem-segmento"}>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold">{segment?.name ?? "Sem segmento"}</h2>
                {segment?.risk === "high" ? (
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">alto risco</span>
                ) : null}
              </div>
              {segment?.description ? <p className="mt-1 text-xs text-muted">{segment.description}</p> : null}
              <ul className="mt-3 flex flex-wrap gap-2">
                {items.map((k) => (
                  <li key={k.id} className="flex items-center gap-1 rounded-full border border-border bg-white py-1 pl-3 pr-1 text-sm">
                    <a
                      href={adLibrarySearchUrl({ term: k.term, searchType: k.search_type, country: k.country })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-primary hover:underline"
                      title="Abrir na Biblioteca de Anúncios"
                    >
                      {k.term} ↗
                    </a>
                    {canEdit ? (
                      <Link
                        href={`/app/ads/new?keyword=${k.id}${segment ? `&segment=${segment.id}` : ""}`}
                        className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/20"
                      >
                        Registrar
                      </Link>
                    ) : null}
                    {canEdit && !k.is_preset ? (
                      <form action={deleteKeywordAction}>
                        <input type="hidden" name="id" value={k.id} />
                        <button className="px-1 text-xs text-muted hover:text-danger" aria-label={`Apagar ${k.term}`}>
                          ✕
                        </button>
                      </form>
                    ) : null}
                  </li>
                ))}
                {!items.length ? <li className="text-sm text-muted">Nenhuma pesquisa neste segmento.</li> : null}
              </ul>
            </Card>
          ))}
        </div>
        {canEdit ? (
          <div className="space-y-6">
            <Card>
              <h2 className="text-base font-semibold">Nova pesquisa</h2>
              <div className="mt-4">
                <NewKeywordForm segments={segments.map((s) => ({ id: s.id, name: s.name }))} />
              </div>
            </Card>
            <Card>
              <h2 className="text-base font-semibold">Novo segmento</h2>
              <div className="mt-4">
                <NewSegmentForm />
              </div>
            </Card>
          </div>
        ) : null}
      </main>
    </>
  );
}
