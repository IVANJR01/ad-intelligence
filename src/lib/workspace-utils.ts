import type { WorkspaceRole } from "@/lib/validation";

export type WorkspaceSummary = { id: string; name: string; role: WorkspaceRole };

/** Escolhe o workspace ativo: o do cookie, se o usuário ainda for membro; senão o primeiro. */
export function pickActiveWorkspace(
  workspaces: WorkspaceSummary[],
  preferredId: string | undefined,
): WorkspaceSummary | null {
  if (workspaces.length === 0) return null;
  return workspaces.find((w) => w.id === preferredId) ?? workspaces[0];
}

