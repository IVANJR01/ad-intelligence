import { requireWorkspace } from "@/lib/workspaces";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import { hasMinRole, ROLE_LABELS, type WorkspaceRole } from "@/lib/validation";
import { Topbar } from "@/components/topbar";
import { Card } from "@/components/ui";
import { AddMemberForm, MemberRow, RenameWorkspaceForm } from "./forms";

export const metadata = { title: "Equipe e acesso" };

type MemberView = { userId: string; role: WorkspaceRole; fullName: string | null };

export default async function MembersPage() {
  const ctx = await requireWorkspace();
  const supabase = await createClient();

  const { data: members, error } = await supabase
    .from("workspace_members")
    .select("user_id, role, created_at")
    .eq("workspace_id", ctx.active.id)
    .order("created_at", { ascending: true });

  if (error) {
    logger.error("members.list_failed", { workspaceId: ctx.active.id, code: error.code });
    throw new Error("Não foi possível carregar a equipe.");
  }

  const ids = (members ?? []).map((m) => m.user_id);
  const { data: profiles } = ids.length
    ? await supabase.from("profiles").select("id, full_name").in("id", ids)
    : { data: [] as { id: string; full_name: string | null }[] };
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));

  const rows: MemberView[] = (members ?? []).map((m) => ({
    userId: m.user_id,
    role: m.role as WorkspaceRole,
    fullName: names.get(m.user_id) ?? null,
  }));

  const canManage = hasMinRole(ctx.active.role, "admin");
  const isOwner = ctx.active.role === "owner";

  return (
    <>
      <Topbar ctx={ctx} title="Equipe e acesso" />
      <main className="grid gap-6 p-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="text-base font-semibold">Membros de {ctx.active.name}</h2>
          <p className="mt-1 text-sm text-muted">Seu papel: {ROLE_LABELS[ctx.active.role]}</p>
          <ul className="mt-4 divide-y divide-border">
            {rows.map((m) => (
              <MemberRow
                key={m.userId}
                workspaceId={ctx.active.id}
                member={m}
                isMe={m.userId === ctx.user.id}
                canManage={canManage}
                isOwner={isOwner}
              />
            ))}
          </ul>
        </Card>

        <div className="space-y-6">
          {canManage ? (
            <Card>
              <h2 className="text-base font-semibold">Adicionar membro</h2>
              <p className="mt-1 text-sm text-muted">A pessoa precisa já ter criado uma conta.</p>
              <div className="mt-4">
                <AddMemberForm workspaceId={ctx.active.id} />
              </div>
            </Card>
          ) : null}
          {canManage ? (
            <Card>
              <h2 className="text-base font-semibold">Nome do workspace</h2>
              <div className="mt-4">
                <RenameWorkspaceForm workspaceId={ctx.active.id} name={ctx.active.name} />
              </div>
            </Card>
          ) : null}
          <Card>
            <h2 className="text-base font-semibold">O que cada papel pode fazer</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li><b className="text-foreground">Proprietário:</b> tudo, inclusive apagar o workspace.</li>
              <li><b className="text-foreground">Administrador:</b> gerencia equipe e configurações.</li>
              <li><b className="text-foreground">Analista:</b> registra e analisa anúncios.</li>
              <li><b className="text-foreground">Leitor:</b> apenas visualiza.</li>
            </ul>
          </Card>
        </div>
      </main>
    </>
  );
}
