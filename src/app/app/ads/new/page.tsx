import { redirect } from "next/navigation";
import { requireWorkspace } from "@/lib/workspaces";
import { listKeywords, listSegments } from "@/lib/ads";
import { hasMinRole } from "@/lib/validation";
import { Topbar } from "@/components/topbar";
import { Card } from "@/components/ui";
import { AdForm } from "./ad-form";

export const metadata = { title: "Registrar anúncio" };

export default async function NewAdPage({ searchParams }: PageProps<"/app/ads/new">) {
  const ctx = await requireWorkspace();
  if (!hasMinRole(ctx.active.role, "analyst")) redirect("/app/ads");
  const sp = await searchParams;
  const [segments, keywords] = await Promise.all([listSegments(ctx.active.id), listKeywords(ctx.active.id)]);
  return (
    <>
      <Topbar ctx={ctx} title="Registrar anúncio" />
      <main className="p-6">
        <Card className="max-w-3xl">
          <p className="mb-6 text-sm text-muted">
            Cole os dados do anúncio que você viu na Biblioteca de Anúncios. Se o mesmo anúncio já estiver cadastrado, o
            sistema não duplica: registra uma nova observação e, se o texto mudou, cria uma nova versão.
          </p>
          <AdForm
            segments={segments.map((s) => ({ id: s.id, name: s.name }))}
            keywords={keywords.map((k) => ({ id: k.id, term: k.term }))}
            defaultSegment={typeof sp.segment === "string" ? sp.segment : ""}
            defaultKeyword={typeof sp.keyword === "string" ? sp.keyword : ""}
          />
        </Card>
      </main>
    </>
  );
}
