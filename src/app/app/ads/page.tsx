import Link from "next/link";
import { requireWorkspace } from "@/lib/workspaces";
import { listAds, listSegments, PAGE_SIZE, type AdFilters } from "@/lib/ads";
import { FORMAT_LABELS, PLATFORM_LABELS, SOURCE_LABELS, STATUS_LABELS } from "@/lib/ad-input";
import { activeDays } from "@/lib/persistence";
import { hasMinRole } from "@/lib/validation";
import { Topbar } from "@/components/topbar";
import { Button, Card, EmptyState, Input, Select } from "@/components/ui";
import { FormatLabel, formatDate, PlatformList, RiskBadges, StatusBadge } from "@/components/ad-badges";

export const metadata = { title: "Anúncios" };

function str(v: string | string[] | undefined) {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

export default async function AdsPage({ searchParams }: PageProps<"/app/ads">) {
  const ctx = await requireWorkspace();
  const sp = await searchParams;
  const filters: AdFilters = {
    q: str(sp.q),
    segment: str(sp.segment),
    status: str(sp.status),
    source: str(sp.source),
    format: str(sp.format),
    platform: str(sp.platform),
    risk: str(sp.risk),
    since: str(sp.since),
    page: Number(str(sp.page) ?? 1) || 1,
  };
  const [segments, { rows, total }] = await Promise.all([listSegments(ctx.active.id), listAds(ctx.active.id, filters)]);
  const segName = new Map(segments.map((s) => [s.id, s.name]));
  const canEdit = hasMinRole(ctx.active.role, "analyst");
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (page: number) => {
    const p = new URLSearchParams();
    Object.entries({ ...filters, page }).forEach(([k, v]) => v && p.set(k, String(v)));
    return `?${p.toString()}`;
  };
  const hasFilters = Object.entries(filters).some(([k, v]) => k !== "page" && v);

  return (
    <>
      <Topbar ctx={ctx} title="Anúncios" />
      <main className="space-y-4 p-6">
        <div className="flex flex-wrap gap-2">
          {canEdit ? (
            <>
              <Link href="/app/ads/new" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90">
                + Registrar anúncio
              </Link>
              <Link href="/app/ads/import" className="rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50">
                Importar CSV
              </Link>
            </>
          ) : null}
        </div>

        <Card className="p-4">
          <form className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8" aria-label="Filtros">
            <Input name="q" defaultValue={filters.q} placeholder="Texto ou anunciante" className="col-span-2 mt-0" />
            <Select name="segment" defaultValue={filters.segment ?? ""}>
              <option value="">Todos os segmentos</option>
              {segments.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
            <Select name="status" defaultValue={filters.status ?? ""}>
              <option value="">Qualquer status</option>
              {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Select name="format" defaultValue={filters.format ?? ""}>
              <option value="">Qualquer formato</option>
              {Object.entries(FORMAT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Select name="platform" defaultValue={filters.platform ?? ""}>
              <option value="">Qualquer plataforma</option>
              {Object.entries(PLATFORM_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Select name="source" defaultValue={filters.source ?? ""}>
              <option value="">Qualquer origem</option>
              {Object.entries(SOURCE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Select name="risk" defaultValue={filters.risk ?? ""}>
              <option value="">Com ou sem sinais de risco</option>
              <option value="1">Só com sinais de risco</option>
            </Select>
            <label className="col-span-2 flex items-center gap-2 text-sm text-muted">
              Identificados desde
              <Input type="date" name="since" defaultValue={filters.since} className="mt-0 w-auto" />
            </label>
            <Button type="submit" variant="secondary">Filtrar</Button>
            {hasFilters ? <Link href="/app/ads" className="self-center text-sm text-primary hover:underline">Limpar</Link> : null}
          </form>
        </Card>

        {rows.length === 0 ? (
          <EmptyState
            title={hasFilters ? "Nenhum anúncio com esses filtros" : "Nenhum anúncio registrado ainda"}
            description={
              hasFilters
                ? "Tente remover algum filtro."
                : "Abra uma pesquisa pronta na Biblioteca de Anúncios e registre os anúncios que encontrar, ou importe um CSV."
            }
            action={
              !hasFilters && canEdit ? (
                <Link href="/app/searches" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white">
                  Ver pesquisas prontas
                </Link>
              ) : undefined
            }
          />
        ) : (
          <Card className="overflow-x-auto p-0">
            <table className="min-w-full text-sm">
              <thead className="border-b border-border bg-slate-50 text-left text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3">Anúncio</th>
                  <th className="px-4 py-3">Segmento</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Formato / plataformas</th>
                  <th className="px-4 py-3" title="Sinal de persistência, não prova de vendas">Dias ativo*</th>
                  <th className="px-4 py-3">Versões</th>
                  <th className="px-4 py-3">Última observação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((ad) => {
                  const days = activeDays(ad);
                  return (
                    <tr key={ad.id} className="align-top hover:bg-slate-50">
                      <td className="max-w-md px-4 py-3">
                        <Link href={`/app/ads/${ad.id}`} className="font-medium hover:text-primary">
                          {ad.advertisers?.name ?? "Anunciante"}
                        </Link>
                        <p className="mt-1 line-clamp-2 text-muted">
                          {ad.current?.headline || ad.current?.body || (ad.meta_ad_id ? `ID ${ad.meta_ad_id}` : "—")}
                        </p>
                        <div className="mt-1"><RiskBadges flags={ad.risk_flags} /></div>
                      </td>
                      <td className="px-4 py-3">{ad.segment_id ? segName.get(ad.segment_id) : "—"}</td>
                      <td className="px-4 py-3"><StatusBadge status={ad.last_status} /></td>
                      <td className="px-4 py-3"><FormatLabel format={ad.format} /><br /><span className="text-muted"><PlatformList platforms={ad.platforms} /></span></td>
                      <td className="px-4 py-3">
                        {days.days ?? "—"}
                        {days.basis ? <span className="block text-xs text-muted">{days.basis === "meta" ? "desde início (Meta)" : "observado"}</span> : null}
                      </td>
                      <td className="px-4 py-3">{ad.version_count}</td>
                      <td className="px-4 py-3">{formatDate(ad.last_observed_at, true)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm text-muted">
              <span>{total} anúncio(s). *Dias ativo é sinal de persistência, não comprova vendas.</span>
              <span className="flex gap-3">
                {filters.page! > 1 ? <Link href={qs(filters.page! - 1)} className="text-primary">← Anterior</Link> : null}
                <span>Página {filters.page} de {pages}</span>
                {filters.page! < pages ? <Link href={qs(filters.page! + 1)} className="text-primary">Próxima →</Link> : null}
              </span>
            </div>
          </Card>
        )}
      </main>
    </>
  );
}
