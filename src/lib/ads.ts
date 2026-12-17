import "server-only";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";

export type Segment = { id: string; name: string; slug: string; risk: "normal" | "high"; is_preset: boolean; description: string | null };
export type Keyword = { id: string; term: string; search_type: "keyword" | "advertiser"; country: string; segment_id: string | null; is_preset: boolean; is_active: boolean };

export type AdRow = {
  id: string;
  source: "manual" | "import" | "meta_api" | "third_party";
  meta_ad_id: string | null;
  library_url: string | null;
  format: "image" | "video" | "carousel" | "text" | "unknown";
  platforms: string[];
  meta_start_date: string | null;
  first_observed_at: string | null;
  last_observed_at: string | null;
  last_seen_active_at: string | null;
  last_status: "active" | "not_found" | "inactive" | null;
  version_count: number;
  observation_count: number;
  risk_flags: string[];
  segment_id: string | null;
  advertisers: { id: string; name: string; meta_page_id: string | null } | null;
  current: { body: string | null; headline: string | null; cta: string | null; landing_url: string | null; media_paths: string[] } | null;
};

const AD_SELECT = `id, source, meta_ad_id, library_url, format, platforms, meta_start_date, first_observed_at,
  last_observed_at, last_seen_active_at, last_status, version_count, observation_count, risk_flags, segment_id,
  advertisers ( id, name, meta_page_id ),
  current:ad_versions!ad_creatives_current_version_fk ( body, headline, cta, landing_url, media_paths )`;

function fail(event: string, error: { code?: string; message?: string }, ctx: Record<string, unknown>): never {
  logger.error(event, { ...ctx, code: error.code, message: error.message });
  throw new Error("Não foi possível carregar os dados. Tente novamente.");
}

export async function listSegments(workspaceId: string): Promise<Segment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("market_segments")
    .select("id, name, slug, risk, is_preset, description")
    .eq("workspace_id", workspaceId)
    .order("is_preset", { ascending: false })
    .order("name");
  if (error) fail("segments.list_failed", error, { workspaceId });
  return (data ?? []) as Segment[];
}

export async function listKeywords(workspaceId: string): Promise<Keyword[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("keywords")
    .select("id, term, search_type, country, segment_id, is_preset, is_active")
    .eq("workspace_id", workspaceId)
    .order("term");
  if (error) fail("keywords.list_failed", error, { workspaceId });
  return (data ?? []) as Keyword[];
}

export type AdFilters = {
  q?: string;
  segment?: string;
  status?: string;
  source?: string;
  format?: string;
  platform?: string;
  risk?: string;
  advertiser?: string;
  since?: string;
  page?: number;
};

export const PAGE_SIZE = 25;

export async function listAds(workspaceId: string, f: AdFilters): Promise<{ rows: AdRow[]; total: number }> {
  const supabase = await createClient();
  let query = supabase
    .from("ad_creatives")
    .select(AD_SELECT, { count: "exact" })
    .eq("workspace_id", workspaceId);

  if (f.segment) query = query.eq("segment_id", f.segment);
  if (f.status) query = query.eq("last_status", f.status);
  if (f.source) query = query.eq("source", f.source);
  if (f.format) query = query.eq("format", f.format);
  if (f.platform) query = query.contains("platforms", [f.platform]);
  if (f.risk === "1") query = query.neq("risk_flags", "{}");
  if (f.advertiser) query = query.eq("advertiser_id", f.advertiser);
  if (f.since) query = query.gte("first_observed_at", f.since);
  if (f.q) {
    const ids = await searchAdIds(workspaceId, f.q);
    query = query.in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  }

  const page = Math.max(1, f.page ?? 1);
  const { data, error, count } = await query
    .order("last_observed_at", { ascending: false, nullsFirst: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error) fail("ads.list_failed", error, { workspaceId });
  return { rows: (data ?? []) as unknown as AdRow[], total: count ?? 0 };
}

/** Busca por palavra no texto/título das versões ou no nome do anunciante. */
async function searchAdIds(workspaceId: string, q: string): Promise<string[]> {
  const supabase = await createClient();
  const term = `%${q.replace(/[%_\\,()]/g, " ").trim()}%`;
  const [versions, advertisers] = await Promise.all([
    supabase.from("ad_versions").select("ad_id").eq("workspace_id", workspaceId).or(`body.ilike.${term},headline.ilike.${term}`).limit(500),
    supabase.from("advertisers").select("id").eq("workspace_id", workspaceId).ilike("name", term).limit(100),
  ]);
  const ids = new Set((versions.data ?? []).map((v) => v.ad_id as string));
  const advIds = (advertisers.data ?? []).map((a) => a.id as string);
  if (advIds.length) {
    const { data } = await supabase.from("ad_creatives").select("id").eq("workspace_id", workspaceId).in("advertiser_id", advIds).limit(500);
    (data ?? []).forEach((a) => ids.add(a.id as string));
  }
  return [...ids];
}

export async function getAd(workspaceId: string, id: string) {
  const supabase = await createClient();
  const { data: ad, error } = await supabase
    .from("ad_creatives")
    .select(AD_SELECT)
    .eq("workspace_id", workspaceId)
    .eq("id", id)
    .maybeSingle();
  if (error) fail("ads.get_failed", error, { workspaceId, id });
  if (!ad) return null;

  const [versions, observations] = await Promise.all([
    supabase
      .from("ad_versions")
      .select("id, version_no, body, headline, cta, landing_url, media_paths, created_at")
      .eq("ad_id", id)
      .order("version_no", { ascending: false }),
    supabase
      .from("ad_observations")
      .select("id, observed_at, status, source, notes, version_id")
      .eq("ad_id", id)
      .order("observed_at", { ascending: false })
      .limit(200),
  ]);
  if (versions.error) fail("ads.versions_failed", versions.error, { id });
  if (observations.error) fail("ads.observations_failed", observations.error, { id });
  return { ad: ad as unknown as AdRow, versions: versions.data ?? [], observations: observations.data ?? [] };
}

export async function signedMediaUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from("creatives").createSignedUrls(paths, 60 * 60);
  if (error) {
    logger.warn("media.sign_failed", { message: error.message });
    return {};
  }
  return Object.fromEntries((data ?? []).flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl]] : [])));
}

export type DashboardStats = {
  total: number;
  active: number;
  newLast7: number;
  advertisers: number;
  persistent: number;
  since7: string;
};

/** Indicadores do dashboard, sempre contados a partir do banco. */
export async function dashboardStats(workspaceId: string): Promise<DashboardStats> {
  const supabase = await createClient();
  const since7 = new Date(Date.now() - 7 * 86400000).toISOString();
  const since30 = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const head = { count: "exact" as const, head: true };
  const [total, active, newer, advertisers, persistentMeta] = await Promise.all([
    supabase.from("ad_creatives").select("id", head).eq("workspace_id", workspaceId),
    supabase.from("ad_creatives").select("id", head).eq("workspace_id", workspaceId).eq("last_status", "active"),
    supabase.from("ad_creatives").select("id", head).eq("workspace_id", workspaceId).gte("first_observed_at", since7),
    supabase.from("advertisers").select("id", head).eq("workspace_id", workspaceId),
    supabase.from("ad_creatives").select("id", head).eq("workspace_id", workspaceId).eq("last_status", "active").lte("meta_start_date", since30),
  ]);
  for (const r of [total, active, newer, advertisers, persistentMeta]) {
    if (r.error) fail("dashboard.stats_failed", r.error, { workspaceId });
  }
  return {
    total: total.count ?? 0,
    active: active.count ?? 0,
    newLast7: newer.count ?? 0,
    advertisers: advertisers.count ?? 0,
    persistent: persistentMeta.count ?? 0,
    since7: since7.slice(0, 10),
  };
}
