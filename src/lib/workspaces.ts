import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser, type CurrentUser } from "@/lib/auth";
import type { WorkspaceRole } from "@/lib/validation";
import { pickActiveWorkspace, type WorkspaceSummary } from "@/lib/workspace-utils";

export type { WorkspaceSummary };
import { logger } from "@/lib/logger";

export const WORKSPACE_COOKIE = "adi_ws";


/** Workspaces dos quais o usuário é membro (RLS garante o isolamento). */
export async function listMyWorkspaces(userId: string): Promise<WorkspaceSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspace_members")
    .select("role, workspaces ( id, name )")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (error) {
    logger.error("workspaces.list_failed", { userId, code: error.code, message: error.message });
    throw new Error("Não foi possível carregar seus workspaces.");
  }

  return (data ?? []).flatMap((row) => {
    const ws = row.workspaces as unknown as { id: string; name: string } | null;
    return ws ? [{ id: ws.id, name: ws.name, role: row.role as WorkspaceRole }] : [];
  });
}

export type WorkspaceContext = {
  user: CurrentUser;
  workspaces: WorkspaceSummary[];
  active: WorkspaceSummary;
};

/** Exige login e um workspace ativo; sem workspace, manda para o onboarding. */
export async function requireWorkspace(): Promise<WorkspaceContext> {
  const user = await requireUser();
  const workspaces = await listMyWorkspaces(user.id);
  const preferred = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  const active = pickActiveWorkspace(workspaces, preferred);
  if (!active) redirect("/app/onboarding");
  return { user, workspaces, active };
}
