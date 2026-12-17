import Link from "next/link";
import { requireWorkspace } from "@/lib/workspaces";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import { rankActivity, TREND_LABELS, TREND_RULES, type ActivityRow, type TrendLabel } from "@/lib/trends";
import { Topbar } from "@/components/topbar";
import { Card, EmptyState } from "@/components/ui";
import { Badge } from "@/components/ad-badges";

export const metadata = { title: "Em alta" };

const TONE: Record<TrendLabel, "green" | "blue" | "slate" | "red" | "amber"> = {
  emergente: "blue",
  crescente: "green",
  estavel: "slate",
  declinio: "red",
  insuficiente: "slate",
};
const WINDOWS = [7, 14, 30];

export default async function TrendingPage({ searchParams }: PageProps<"/app/trending">) {
  const ctx = await requireWorkspace();
  const sp = await searchParams;
  const days = WINDOWS.includes(Number(sp.dias)) ? Number(sp.dias) : 14;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("segment_activity", { p_workspace_id: ctx.active.id, p_days: days });
  if (error) {
    logger.error("trending.load_failed", { workspaceId: ctx.active.id, code: error.code });
    throw new Error("Não foi possível calcular a atividade.");
  }
  const rows = rankActivity((data ?? []) as ActivityRow[]);
  const withData = rows.filter((r) => r.current_ads > 0 || r.previous_ads > 0);

  return (
    <>
      <Topbar ctx={ctx} title="Em alta" />
      <main className="space-y-4 p-6">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          Comparar os últimos
          {WINDOWS.map((w) => (
            <Link key={w} href={`?dias=${w}`} className={`rounded-lg px-3 py-1 ${w === days ? "bg-primary text-white" : "border border-border bg-white"}`}>
              {w} dias
            </Link>
          ))}
          com os {days} dias anteriores.
        </div>

        {withData.length === 0 ? (
          <EmptyState
            title="Ainda não há observações suficientes"
            description="Registre anúncios em vários segmentos e volte a observá-los ao longo dos dias. As tendências aparecem quando há histórico comparável."
            action={<Link href="/app/searches" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white">Começar coleta</Link>}
          />
        ) : (
          <Card className="overflow-x-auto p-0">
            <table className="min-w-full text-sm">
              <thead className="border-b border-border bg-slate-50 text-left text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3">Segmento</th>
                  <th className="px-4 py-3">Anúncios ativos (atual)</th>
                  <th className="px-4 py-3">Período anterior</th>
                  <th className="px-4 py-3">Variação</th>
                  <th className="px-4 py-3">Anunciantes</th>
                  <th className="px-4 py-3">Classificação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {withData.map((r) => (
                  <tr key={r.segment_id}>
                    <td className="px-4 py-3">
                      <Link href={`/app/ads?segment=${r.segment_id}`} className="font-medium hover:text-primary">{r.segment_name}</Link>
                      {r.segment_risk === "high" ? <span className="ml-2"><Badge tone="amber">alto risco</Badge></span> : null}
                    </td>
                    <td className="px-4 py-3">{r.current_ads}</td>
                    <td className="px-4 py-3">{r.previous_ads}</td>
                    <td className="px-4 py-3">{r.growth === null ? "—" : `${r.growth > 0 ? "+" : ""}${r.growth}%`}</td>
                    <td className="px-4 py-3">{r.current_advertisers}</td>
                    <td className="px-4 py-3"><Badge tone={TONE[r.trend]}>{TREND_LABELS[r.trend]}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        <Card>
          <h2 className="text-sm font-semibold">Como calculamos</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
            <li>Contamos anúncios <b>distintos</b> observados como ativos em cada janela, não o número de vezes que foram vistos.</li>
            <li>Só classificamos com pelo menos {TREND_RULES.minAds} anúncios e {TREND_RULES.minAdvertisers} anunciantes diferentes. Abaixo disso: &quot;dados insuficientes&quot;.</li>
            <li>Crescente/declínio: variação de {TREND_RULES.growth * 100}% ou mais entre as janelas.</li>
            <li>O resultado reflete o que <b>você coletou</b>, não o mercado inteiro. Mais coleta = retrato mais fiel.</li>
          </ul>
        </Card>
      </main>
    </>
  );
}
