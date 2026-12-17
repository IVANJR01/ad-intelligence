import Link from "next/link";
import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/workspaces";
import { getAd, listSegments, signedMediaUrls } from "@/lib/ads";
import { adLibraryAdUrl } from "@/lib/ad-library";
import { activeDays, daysBetween, longevityBand } from "@/lib/persistence";
import { SOURCE_LABELS, STATUS_LABELS } from "@/lib/ad-input";
import { hasMinRole } from "@/lib/validation";
import { Topbar } from "@/components/topbar";
import { Card } from "@/components/ui";
import { FormatLabel, formatDate, PlatformList, RiskBadges, SourceBadge, StatusBadge } from "@/components/ad-badges";
import { ObserveForm } from "./observe-form";

export const metadata = { title: "Anúncio" };

const REGISTERED: Record<string, string> = {
  novo: "Anúncio registrado.",
  versao: "Este anúncio já existia: registramos uma nova versão do criativo e uma nova observação.",
  duplicado: "Este anúncio já existia com o mesmo conteúdo: não duplicamos, só registramos uma nova observação.",
};

export default async function AdDetailPage({ params, searchParams }: PageProps<"/app/ads/[id]">) {
  const ctx = await requireWorkspace();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [result, segments] = await Promise.all([getAd(ctx.active.id, id), listSegments(ctx.active.id)]);
  if (!result) notFound();
  const { ad, versions, observations } = result;
  const media = await signedMediaUrls(versions.flatMap((v) => v.media_paths as string[]));
  const days = activeDays(ad);
  const segment = segments.find((s) => s.id === ad.segment_id);
  const registered = typeof sp.registrado === "string" ? REGISTERED[sp.registrado] : undefined;

  return (
    <>
      <Topbar ctx={ctx} title={ad.advertisers?.name ?? "Anúncio"} />
      <main className="grid gap-6 p-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {registered ? <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm text-success">{registered}</p> : null}
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={ad.last_status} />
              <SourceBadge source={ad.source} />
              {segment ? <span className="text-sm text-muted">{segment.name}</span> : null}
            </div>
            <div className="mt-3"><RiskBadges flags={ad.risk_flags} /></div>
            {ad.risk_flags.length ? (
              <p className="mt-1 text-xs text-muted">Sinais detectados automaticamente no texto. São indícios para estudo, não prova de fraude.</p>
            ) : null}
            <dl className="mt-4 grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
              <div><dt className="text-muted">Início (Meta)</dt><dd>{formatDate(ad.meta_start_date)}</dd></div>
              <div><dt className="text-muted">1ª observação</dt><dd>{formatDate(ad.first_observed_at)}</dd></div>
              <div><dt className="text-muted">Última vez ativo</dt><dd>{formatDate(ad.last_seen_active_at)}</dd></div>
              <div><dt className="text-muted">Última observação</dt><dd>{formatDate(ad.last_observed_at)}</dd></div>
              <div>
                <dt className="text-muted">Dias ativo*</dt>
                <dd>{days.days ?? "—"} {days.basis ? <span className="text-xs text-muted">({days.basis === "meta" ? "desde início Meta" : "observado"})</span> : null}</dd>
              </div>
              <div><dt className="text-muted">Faixa</dt><dd>{longevityBand(days.days) ?? "—"}</dd></div>
              <div><dt className="text-muted">Dias entre 1ª e última obs.</dt><dd>{daysBetween(ad.first_observed_at, ad.last_observed_at) ?? "—"}</dd></div>
              <div><dt className="text-muted">Observações / versões</dt><dd>{ad.observation_count} / {ad.version_count}</dd></div>
              <div><dt className="text-muted">Formato</dt><dd><FormatLabel format={ad.format} /></dd></div>
              <div className="col-span-2"><dt className="text-muted">Plataformas</dt><dd><PlatformList platforms={ad.platforms} /></dd></div>
              <div>
                <dt className="text-muted">Biblioteca</dt>
                <dd>
                  {ad.meta_ad_id || ad.library_url ? (
                    <a href={ad.library_url ?? adLibraryAdUrl(ad.meta_ad_id!)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                      Abrir ↗
                    </a>
                  ) : "—"}
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-muted">*Tempo ativo é sinal de persistência publicitária. Não comprova vendas nem rentabilidade.</p>
          </Card>

          <Card>
            <h2 className="text-base font-semibold">Versões do criativo ({versions.length})</h2>
            <ol className="mt-4 space-y-4">
              {versions.map((v) => (
                <li key={v.id} className="rounded-lg border border-border p-4">
                  <p className="text-xs text-muted">
                    Versão {v.version_no} · registrada em {formatDate(v.created_at, true)}
                    {v.id === versions[0]?.id ? " · atual" : ""}
                  </p>
                  {v.headline ? <p className="mt-2 font-medium">{v.headline}</p> : null}
                  {v.body ? <p className="mt-2 whitespace-pre-wrap text-sm">{v.body}</p> : null}
                  <p className="mt-2 text-xs text-muted">
                    {v.cta ? `CTA: ${v.cta}` : null}
                    {v.landing_url ? <> · <a href={v.landing_url} target="_blank" rel="noopener noreferrer nofollow" className="text-primary">{v.landing_url}</a></> : null}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(v.media_paths as string[]).map((p) =>
                      media[p] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={p} src={media[p]} alt="Criativo" className="max-h-64 rounded border border-border" />
                      ) : null,
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-6">
          {hasMinRole(ctx.active.role, "analyst") ? (
            <Card>
              <h2 className="text-base font-semibold">Nova observação</h2>
              <p className="mt-1 text-xs text-muted">
                Verificou de novo na Biblioteca? Registre aqui. &quot;Não encontrado&quot; não significa que o anúncio foi removido.
              </p>
              <div className="mt-4"><ObserveForm adId={ad.id} /></div>
              <Link href={`/app/ads/new`} className="mt-3 block text-xs text-primary hover:underline">
                O texto mudou? Registre de novo pelo formulário (com o mesmo link) para criar uma versão.
              </Link>
            </Card>
          ) : null}
          <Card>
            <h2 className="text-base font-semibold">Histórico de observações</h2>
            <ol className="mt-4 space-y-3 text-sm">
              {observations.map((o) => (
                <li key={o.id} className="border-l-2 border-border pl-3">
                  <p>
                    <b>{STATUS_LABELS[o.status as keyof typeof STATUS_LABELS]}</b> · {formatDate(o.observed_at, true)}
                  </p>
                  <p className="text-xs text-muted">
                    {SOURCE_LABELS[o.source as keyof typeof SOURCE_LABELS]}
                    {o.notes ? ` · ${o.notes}` : ""}
                  </p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </main>
    </>
  );
}
