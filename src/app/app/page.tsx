import Link from "next/link";
import { requireWorkspace } from "@/lib/workspaces";
import { dashboardStats } from "@/lib/ads";
import { createClient } from "@/lib/supabase/server";
import { rankActivity, TREND_LABELS, type ActivityRow } from "@/lib/trends";
import { Topbar } from "@/components/topbar";
import { Card, EmptyState } from "@/components/ui";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const ctx = await requireWorkspace();
  const supabase = await createClient();
  const [stats, activity] = await Promise.all([
    dashboardStats(ctx.active.id),
    supabase.rpc("segment_activity", { p_workspace_id: ctx.active.id, p_days: 14 }),
  ]);
  const top = rankActivity(((activity.data ?? []) as ActivityRow[])).filter((r) => r.current_ads > 0).slice(0, 5);

  const metrics = [
    { label: "Anúncios cadastrados", value: stats.total, href: "/app/ads" },
    { label: "Observados como ativos", value: stats.active, href: "/app/ads?status=active" },
    { label: "Novos (7 dias)", value: stats.newLast7, href: `/app/ads?since=${stats.since7}` },
    { label: "Anunciantes", value: stats.advertisers, href: "/app/ads" },
    { label: "Ativos há 30+ dias (Meta)", value: stats.persistent, href: "/app/ads?status=active" },
  ];

  return (
    <>
      <Topbar ctx={ctx} title="Dashboard" />
      <main className="space-y-6 p-6">
        <section aria-label="Indicadores" className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {metrics.map((m) => (
            <Link key={m.label} href={m.href}>
              <Card className="p-4 transition-colors hover:border-primary">
                <p className="text-xs font-medium text-muted">{m.label}</p>
                <p className="mt-2 text-2xl font-semibold">{m.value}</p>
              </Card>
            </Link>
          ))}
        </section>

        {stats.total === 0 ? (
          <EmptyState
            title="Nenhum anúncio coletado neste workspace"
            description="Comece pelas pesquisas prontas (SST, nichos gerais e ofertas black): elas abrem a Biblioteca de Anúncios da Meta e você registra o que encontrar. Também dá para importar um CSV."
            action={
              <div className="flex gap-2">
                <Link href="/app/searches" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white">Ver pesquisas</Link>
                <Link href="/app/ads/import" className="rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium">Importar CSV</Link>
              </div>
            }
          />
        ) : (
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Segmentos com mais anúncios ativos (14 dias)</h2>
              <Link href="/app/trending" className="text-sm text-primary hover:underline">Ver Em alta →</Link>
            </div>
            {top.length ? (
              <ul className="mt-4 divide-y divide-border text-sm">
                {top.map((r) => (
                  <li key={r.segment_id} className="flex items-center justify-between py-2">
                    <span>{r.segment_name}</span>
                    <span className="text-muted">{r.current_ads} anúncios · {r.current_advertisers} anunciantes · {TREND_LABELS[r.trend]}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted">Nenhum anúncio com segmento observado nos últimos 14 dias.</p>
            )}
          </Card>
        )}

        <Card>
          <h2 className="text-sm font-semibold">Sobre os dados</h2>
          <p className="mt-2 text-sm text-muted">
            Todos os números acima são contados a partir do que foi registrado neste workspace. A API oficial da Meta não
            retorna anúncios comerciais veiculados só no Brasil, então a coleta é feita por captura manual assistida e
            importação. Tempo ativo é sinal de persistência, não prova de vendas.
          </p>
        </Card>
      </main>
    </>
  );
}
