"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspace } from "@/lib/workspaces";
import { adInputSchema, csvRowToInput, toRegisterPayload } from "@/lib/ad-input";
import { csvToRecords } from "@/lib/csv";
import { firstError, hasMinRole, slugify } from "@/lib/validation";
import { logger, userMessageFromDbError } from "@/lib/logger";
import type { ActionState } from "@/lib/action-state";

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};
const MAX_IMAGE = 4 * 1024 * 1024;
const MAX_CSV_ROWS = 500;

function readForm(form: FormData) {
  const obj: Record<string, unknown> = {};
  form.forEach((v, k) => {
    if (typeof v !== "string" || k.startsWith("$")) return;
    if (k === "platforms") obj.platforms = [...((obj.platforms as string[]) ?? []), v];
    else obj[k] = v;
  });
  return obj;
}

export async function registerAdAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireWorkspace();
  if (!hasMinRole(ctx.active.role, "analyst")) return { error: "Seu papel não permite registrar anúncios." };
  const supabase = await createClient();

  // Valida antes do upload para não deixar arquivo órfão.
  const preParsed = adInputSchema.safeParse({ ...readForm(form), media_paths: [] });
  const file = form.get("media");
  const hasFile = file instanceof File && file.size > 0;
  if (!preParsed.success && !(hasFile && firstError(preParsed.error).startsWith("Informe o texto"))) {
    return { error: firstError(preParsed.error) };
  }

  // Upload opcional do print/imagem do criativo (bucket privado por workspace).
  const media: string[] = [];
  if (hasFile) {
    const ext = IMAGE_TYPES[file.type];
    if (!ext) return { error: "Envie uma imagem JPG, PNG, WEBP ou GIF." };
    if (file.size > MAX_IMAGE) return { error: "A imagem pode ter no máximo 4 MB." };
    const path = `${ctx.active.id}/${randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("creatives").upload(path, file, { contentType: file.type });
    if (error) {
      logger.error("ads.media_upload_failed", { workspaceId: ctx.active.id, message: error.message });
      return { error: "Não foi possível enviar a imagem. Tente novamente." };
    }
    media.push(path);
  }

  const parsed = adInputSchema.safeParse({ ...readForm(form), media_paths: media });
  if (!parsed.success) return { error: firstError(parsed.error) };

  const { data, error } = await supabase.rpc("register_ad", {
    p_workspace_id: ctx.active.id,
    p: toRegisterPayload(parsed.data, "manual"),
  });
  if (error) {
    logger.warn("ads.register_failed", { workspaceId: ctx.active.id, code: error.code, message: error.message });
    return { error: userMessageFromDbError(error) };
  }
  const result = data as { ad_id: string; ad_created: boolean; version_created: boolean };
  logger.info("ads.registered", { workspaceId: ctx.active.id, ...result });
  revalidatePath("/app", "layout");
  const flag = result.ad_created ? "novo" : result.version_created ? "versao" : "duplicado";
  redirect(`/app/ads/${result.ad_id}?registrado=${flag}`);
}

const observeSchema = z.object({
  adId: z.uuid(),
  status: z.enum(["active", "not_found", "inactive"]),
  notes: z.string().trim().max(2000).optional(),
});

export async function observeAdAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireWorkspace();
  const parsed = observeSchema.safeParse(readForm(form));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("observe_ad", {
    p_ad_id: parsed.data.adId,
    p_status: parsed.data.status,
    p_notes: parsed.data.notes || null,
  });
  if (error) return { error: userMessageFromDbError(error) };
  logger.info("ads.observed", { workspaceId: ctx.active.id, adId: parsed.data.adId, status: parsed.data.status });
  revalidatePath(`/app/ads/${parsed.data.adId}`);
  return { success: "Observação registrada." };
}

export type ImportReport = { created: number; versions: number; duplicates: number; errors: string[] };
export type ImportState = ActionState & { report?: ImportReport };

export async function importCsvAction(_prev: ImportState, form: FormData): Promise<ImportState> {
  const ctx = await requireWorkspace();
  if (!hasMinRole(ctx.active.role, "analyst")) return { error: "Seu papel não permite importar anúncios." };
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Escolha um arquivo CSV." };
  if (file.size > 2 * 1024 * 1024) return { error: "O CSV pode ter no máximo 2 MB." };

  const records = csvToRecords(await file.text());
  if (!records.length) return { error: "O arquivo não tem linhas de dados." };
  if (records.length > MAX_CSV_ROWS) return { error: `Máximo de ${MAX_CSV_ROWS} linhas por importação.` };

  const supabase = await createClient();
  const { data: segments } = await supabase
    .from("market_segments")
    .select("id, slug, name")
    .eq("workspace_id", ctx.active.id);
  const segByKey = new Map<string, string>();
  (segments ?? []).forEach((s) => {
    segByKey.set(s.slug.toLowerCase(), s.id);
    segByKey.set(s.name.toLowerCase(), s.id);
  });
  const defaultSegment = form.get("segment_id")?.toString() || undefined;

  const report: ImportReport = { created: 0, versions: 0, duplicates: 0, errors: [] };
  for (const [i, rec] of records.entries()) {
    const line = i + 2;
    const segRef = (rec.segmento ?? rec.segment ?? "").toLowerCase().trim();
    const input = { ...csvRowToInput(rec), segment_id: (segRef && segByKey.get(segRef)) || defaultSegment };
    const parsed = adInputSchema.safeParse(input);
    if (!parsed.success) {
      report.errors.push(`Linha ${line}: ${firstError(parsed.error)}`);
      continue;
    }
    const { data, error } = await supabase.rpc("register_ad", {
      p_workspace_id: ctx.active.id,
      p: toRegisterPayload(parsed.data, "import"),
    });
    if (error) {
      report.errors.push(`Linha ${line}: ${userMessageFromDbError(error)}`);
      continue;
    }
    const r = data as { ad_created: boolean; version_created: boolean };
    if (r.ad_created) report.created++;
    else if (r.version_created) report.versions++;
    else report.duplicates++;
  }

  logger.info("ads.csv_imported", {
    workspaceId: ctx.active.id,
    rows: records.length,
    created: report.created,
    versions: report.versions,
    duplicates: report.duplicates,
    errors: report.errors.length,
  });
  revalidatePath("/app", "layout");
  return {
    report,
    success: `Importação concluída: ${report.created} novos, ${report.versions} novas versões, ${report.duplicates} já existentes.`,
  };
}

const keywordSchema = z.object({
  term: z.string().trim().min(2, "A pesquisa precisa ter pelo menos 2 caracteres").max(100, "Máximo de 100 caracteres"),
  search_type: z.enum(["keyword", "advertiser"]).default("keyword"),
  segment_id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
});

export async function createKeywordAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireWorkspace();
  const parsed = keywordSchema.safeParse(readForm(form));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("keywords").insert({
    workspace_id: ctx.active.id,
    term: parsed.data.term,
    search_type: parsed.data.search_type,
    segment_id: parsed.data.segment_id ?? null,
    created_by: ctx.user.id,
  });
  if (error) {
    if (error.code === "23505") return { error: "Essa pesquisa já existe." };
    return { error: userMessageFromDbError(error) };
  }
  revalidatePath("/app/searches");
  return { success: "Pesquisa salva." };
}

const segmentSchema = z.object({
  name: z.string().trim().min(2, "Nome muito curto").max(80, "Nome muito longo"),
  risk: z.enum(["normal", "high"]).default("normal"),
});

export async function createSegmentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireWorkspace();
  const parsed = segmentSchema.safeParse(readForm(form));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const slug = slugify(parsed.data.name);
  if (slug.length < 2) return { error: "Use letras ou números no nome." };
  const supabase = await createClient();
  const { error } = await supabase.from("market_segments").insert({
    workspace_id: ctx.active.id,
    name: parsed.data.name,
    slug,
    risk: parsed.data.risk,
  });
  if (error) {
    if (error.code === "23505") return { error: "Já existe um segmento com esse nome." };
    return { error: userMessageFromDbError(error) };
  }
  revalidatePath("/app/searches");
  return { success: "Segmento criado." };
}

export async function deleteKeywordAction(form: FormData): Promise<void> {
  await requireWorkspace();
  const id = form.get("id")?.toString();
  if (!id) return;
  const supabase = await createClient();
  const { error } = await supabase.from("keywords").delete().eq("id", id);
  if (error) logger.warn("keywords.delete_failed", { id, code: error.code });
  revalidatePath("/app/searches");
}
