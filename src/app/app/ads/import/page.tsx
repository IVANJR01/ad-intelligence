import { redirect } from "next/navigation";
import { requireWorkspace } from "@/lib/workspaces";
import { listSegments } from "@/lib/ads";
import { hasMinRole } from "@/lib/validation";
import { Topbar } from "@/components/topbar";
import { Card } from "@/components/ui";
import { ImportForm } from "./import-form";

export const metadata = { title: "Importar anúncios" };

const COLUMNS: [string, string][] = [
  ["anunciante", "Nome do anunciante (obrigatório)"],
  ["id_anuncio", "ID ou link do anúncio na Biblioteca"],
  ["id_pagina", "ID ou link da página do anunciante"],
  ["texto", "Texto principal"],
  ["titulo", "Título"],
  ["cta", "Texto do botão"],
  ["link_destino", "URL de destino"],
  ["formato", "imagem, video, carrossel ou texto"],
  ["plataformas", "facebook|instagram"],
  ["data_inicio", "Início da veiculação (AAAA-MM-DD ou DD/MM/AAAA)"],
  ["data_observacao", "Quando foi visto (vazio = agora)"],
  ["segmento", "Nome ou código do segmento"],
];

export default async function ImportPage() {
  const ctx = await requireWorkspace();
  if (!hasMinRole(ctx.active.role, "analyst")) redirect("/app/ads");
  const segments = await listSegments(ctx.active.id);
  return (
    <>
      <Topbar ctx={ctx} title="Importar anúncios (CSV)" />
      <main className="grid gap-6 p-6 lg:grid-cols-2">
        <Card>
          <ImportForm segments={segments.map((s) => ({ id: s.id, name: s.name }))} />
        </Card>
        <Card>
          <h2 className="text-sm font-semibold">Colunas aceitas</h2>
          <p className="mt-1 text-xs text-muted">
            Separador vírgula ou ponto e vírgula (Excel). Até 500 linhas. Use apenas dados que você tem direito de usar.
          </p>
          <table className="mt-3 w-full text-sm">
            <tbody className="divide-y divide-border">
              {COLUMNS.map(([c, d]) => (
                <tr key={c}>
                  <td className="py-1.5 pr-3 font-mono text-xs">{c}</td>
                  <td className="py-1.5 text-muted">{d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </main>
    </>
  );
}
