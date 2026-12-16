import { requireWorkspace } from "@/lib/workspaces";
import { Topbar } from "@/components/topbar";
import { Card, EmptyState } from "@/components/ui";

export const metadata = { title: "Dashboard" };

const METRICS = [
  "Anúncios cadastrados",
  "Observados como ativos",
  "Novos anúncios",
  "Anunciantes monitorados",
  "Anúncios persistentes",
  "Oportunidades",
];

export default async function DashboardPage() {
  const ctx = await requireWorkspace();

  return (
    <>
      <Topbar ctx={ctx} title="Dashboard" />
      <main className="space-y-6 p-6">
        <section aria-label="Indicadores" className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
          {METRICS.map((label) => (
            <Card key={label} className="p-4">
              <p className="text-xs font-medium text-muted">{label}</p>
              <p className="mt-2 text-sm text-muted">Sem dados ainda</p>
            </Card>
          ))}
        </section>

        <EmptyState
          title="Nenhum anúncio coletado neste workspace"
          description="Os indicadores aparecem aqui assim que você registrar as primeiras observações. O cadastro de pesquisas e o registro de anúncios chegam na próxima etapa (coleta)."
        />

        <Card>
          <h2 className="text-sm font-semibold">Sobre os dados</h2>
          <p className="mt-2 text-sm text-muted">
            A API oficial da Meta não retorna anúncios comerciais veiculados apenas no Brasil. Por isso, a coleta para o
            mercado brasileiro será feita por captura manual assistida e importação de dados autorizados. Cada anúncio
            guarda a sua origem, e nenhum número é estimado sem evidência.
          </p>
        </Card>
      </main>
    </>
  );
}
