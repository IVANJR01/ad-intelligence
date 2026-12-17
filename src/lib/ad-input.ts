import { z } from "zod";
import { extractMetaAdId, extractPageId } from "@/lib/ad-library";
import { detectRiskSignals } from "@/lib/risk-signals";

export const FORMATS = ["image", "video", "carousel", "text", "unknown"] as const;
export const FORMAT_LABELS: Record<(typeof FORMATS)[number], string> = {
  image: "Imagem",
  video: "Vídeo",
  carousel: "Carrossel",
  text: "Só texto",
  unknown: "Não informado",
};
export const PLATFORMS = ["facebook", "instagram", "messenger", "audience_network", "threads"] as const;
export const PLATFORM_LABELS: Record<(typeof PLATFORMS)[number], string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  messenger: "Messenger",
  audience_network: "Audience Network",
  threads: "Threads",
};
export const SOURCE_LABELS = {
  manual: "Captura manual",
  import: "Importação",
  meta_api: "API Meta",
  third_party: "Terceiros",
} as const;
export const STATUS_LABELS = {
  active: "Ativo",
  not_found: "Não encontrado",
  inactive: "Inativo",
} as const;

const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres`)
    .optional()
    .transform((v) => (v ? v : undefined));

const optUrl = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : undefined))
  .refine((v) => !v || /^https?:\/\//i.test(v), "Link deve começar com http:// ou https://");

const PT_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const optDate = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined;
    const br = v.match(PT_DATE);
    const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : v;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(Date.parse(iso))) {
      ctx.addIssue({ code: "custom", message: `Data inválida: ${v}` });
      return z.NEVER;
    }
    return iso;
  });

/** Entrada de um anúncio observado (formulário manual ou linha de CSV). */
export const adInputSchema = z
  .object({
    advertiser_name: optText(200),
    advertiser_ref: optText(500), // ID ou link da página do anunciante
    ad_ref: optText(500), // ID ou link do anúncio na Biblioteca
    body: optText(10000),
    headline: optText(500),
    cta: optText(100),
    landing_url: optUrl,
    format: z.enum(FORMATS).optional().default("unknown"),
    platforms: z.array(z.enum(PLATFORMS)).optional().default([]),
    meta_start_date: optDate,
    segment_id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
    keyword_id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
    notes: optText(2000),
    observed_at: optDate,
    media_paths: z.array(z.string()).optional().default([]),
  })
  .superRefine((v, ctx) => {
    if (!v.advertiser_name && !extractPageId(v.advertiser_ref)) {
      ctx.addIssue({ code: "custom", message: "Informe o nome do anunciante", path: ["advertiser_name"] });
    }
    if (v.ad_ref && !extractMetaAdId(v.ad_ref)) {
      ctx.addIssue({ code: "custom", message: "ID/link do anúncio inválido (use o link da Biblioteca com ?id=)", path: ["ad_ref"] });
    }
    if (!v.body && !v.headline && !v.media_paths.length && !extractMetaAdId(v.ad_ref)) {
      ctx.addIssue({ code: "custom", message: "Informe o texto, o título, uma mídia ou o ID do anúncio", path: ["body"] });
    }
  });

export type AdInput = z.infer<typeof adInputSchema>;

/** Monta o payload da RPC register_ad. */
export function toRegisterPayload(input: AdInput, source: "manual" | "import") {
  const metaAdId = extractMetaAdId(input.ad_ref);
  const pageId = extractPageId(input.advertiser_ref);
  return {
    source,
    status: "active" as const,
    advertiser_name: input.advertiser_name ?? null,
    meta_page_id: pageId,
    page_url: input.advertiser_ref && /^https?:\/\//i.test(input.advertiser_ref) ? input.advertiser_ref : null,
    meta_ad_id: metaAdId,
    library_url: input.ad_ref && /^https?:\/\//i.test(input.ad_ref) ? input.ad_ref : null,
    body: input.body ?? null,
    headline: input.headline ?? null,
    cta: input.cta ?? null,
    landing_url: input.landing_url ?? null,
    format: input.format,
    platforms: input.platforms,
    meta_start_date: input.meta_start_date ?? null,
    segment_id: input.segment_id ?? null,
    keyword_id: input.keyword_id ?? null,
    notes: input.notes ?? null,
    observed_at: input.observed_at ?? null,
    media_paths: input.media_paths,
    risk_flags: detectRiskSignals(input.body, input.headline, input.cta),
  };
}

/** Converte uma linha de CSV (cabeçalhos em PT ou EN) para a entrada de anúncio. */
export function csvRowToInput(row: Record<string, string>): Record<string, unknown> {
  const pick = (...keys: string[]) => keys.map((k) => row[k]).find((v) => v !== undefined && v !== "");
  const platforms = (pick("plataformas", "platforms") ?? "")
    .toLowerCase()
    .split(/[|,/ ]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const formatRaw = (pick("formato", "format") ?? "").toLowerCase();
  const formatMap: Record<string, string> = {
    imagem: "image", image: "image", video: "video", vídeo: "video", carrossel: "carousel",
    carousel: "carousel", texto: "text", text: "text",
  };
  return {
    advertiser_name: pick("anunciante", "advertiser", "advertiser_name", "pagina", "page_name"),
    advertiser_ref: pick("id_pagina", "page_id", "meta_page_id", "link_pagina", "page_url"),
    ad_ref: pick("id_anuncio", "ad_id", "meta_ad_id", "link_anuncio", "library_url", "link_biblioteca"),
    body: pick("texto", "body", "texto_principal", "ad_creative_body"),
    headline: pick("titulo", "headline", "title"),
    cta: pick("cta", "chamada"),
    landing_url: pick("link_destino", "landing_url", "url"),
    format: formatMap[formatRaw] ?? (formatRaw ? "unknown" : undefined),
    platforms,
    meta_start_date: pick("data_inicio", "start_date", "inicio_veiculacao", "ad_delivery_start_time")?.slice(0, 10),
    observed_at: pick("data_observacao", "observed_at")?.slice(0, 10),
    notes: pick("observacoes", "notas", "notes"),
  };
}
