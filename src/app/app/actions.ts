"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { listMyWorkspaces, WORKSPACE_COOKIE } from "@/lib/workspaces";
import {
  addMemberSchema,
  changeRoleSchema,
  firstError,
  formToObject,
  removeMemberSchema,
  workspaceNameSchema,
} from "@/lib/validation";
import { logger, userMessageFromDbError } from "@/lib/logger";
import type { ActionState } from "@/lib/action-state";

const COOKIE_OPTS = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

async function audit(workspaceId: string, event: string, context: Record<string, unknown>) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("log_event", {
    p_workspace_id: workspaceId,
    p_level: "info",
    p_event: event,
    p_context: context,
  });
  if (error) logger.warn("audit.write_failed", { event, code: error.code });
}

export async function createWorkspaceAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = workspaceNameSchema.safeParse(formToObject(form));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_workspace", { p_name: parsed.data.name }).single();
  if (error || !data) {
    logger.error("workspace.create_failed", { userId: user.id, code: error?.code, message: error?.message });
    return { error: userMessageFromDbError(error) };
  }

  const ws = data as { id: string };
  (await cookies()).set(WORKSPACE_COOKIE, ws.id, COOKIE_OPTS);
  await audit(ws.id, "workspace.created", {});
  logger.info("workspace.created", { userId: user.id, workspaceId: ws.id });
  redirect("/app");
}

export async function switchWorkspaceAction(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = form.get("workspaceId")?.toString();
  const mine = await listMyWorkspaces(user.id);
  if (id && mine.some((w) => w.id === id)) {
    (await cookies()).set(WORKSPACE_COOKIE, id, COOKIE_OPTS);
  }
  redirect("/app");
}

export async function renameWorkspaceAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = workspaceNameSchema.safeParse(formToObject(form));
  const workspaceId = form.get("workspaceId")?.toString() ?? "";
  if (!parsed.success) return { error: firstError(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspaces")
    .update({ name: parsed.data.name })
    .eq("id", workspaceId)
    .select("id");
  if (error) return { error: userMessageFromDbError(error) };
  if (!data?.length) return { error: "Você não tem permissão para renomear este workspace." };

  await audit(workspaceId, "workspace.renamed", { name: parsed.data.name });
  revalidatePath("/app", "layout");
  return { success: "Nome atualizado." };
}

export async function addMemberAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = addMemberSchema.safeParse(formToObject(form));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("add_workspace_member", {
    p_workspace_id: parsed.data.workspaceId,
    p_email: parsed.data.email,
    p_role: parsed.data.role,
  });
  if (error) {
    logger.warn("members.add_failed", { workspaceId: parsed.data.workspaceId, code: error.code });
    return { error: userMessageFromDbError(error) };
  }

  await audit(parsed.data.workspaceId, "members.added", { role: parsed.data.role });
  revalidatePath("/app/settings/members");
  return { success: "Membro adicionado." };
}

export async function changeRoleAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = changeRoleSchema.safeParse(formToObject(form));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspace_members")
    .update({ role: parsed.data.role })
    .eq("workspace_id", parsed.data.workspaceId)
    .eq("user_id", parsed.data.userId)
    .select("user_id");
  if (error) return { error: userMessageFromDbError(error) };
  if (!data?.length) return { error: "Você não tem permissão para alterar papéis." };

  await audit(parsed.data.workspaceId, "members.role_changed", { userId: parsed.data.userId, role: parsed.data.role });
  revalidatePath("/app/settings/members");
  return { success: "Papel atualizado." };
}

export async function removeMemberAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = removeMemberSchema.safeParse(formToObject(form));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspace_members")
    .delete()
    .eq("workspace_id", parsed.data.workspaceId)
    .eq("user_id", parsed.data.userId)
    .select("user_id");
  if (error) return { error: userMessageFromDbError(error) };
  if (!data?.length) return { error: "Você não tem permissão para remover este membro." };

  if (parsed.data.userId === user.id) {
    (await cookies()).delete(WORKSPACE_COOKIE);
    redirect("/app");
  }
  await audit(parsed.data.workspaceId, "members.removed", { userId: parsed.data.userId });
  revalidatePath("/app/settings/members");
  return { success: "Membro removido." };
}
