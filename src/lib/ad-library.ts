/**
 * Monta links para a Biblioteca de Anúncios oficial da Meta.
 * O usuário abre o link no próprio navegador e registra o que observar:
 * o sistema NÃO faz scraping do site.
 */
const BASE = "https://www.facebook.com/ads/library/";

export function adLibrarySearchUrl(opts: {
  term: string;
  searchType?: "keyword" | "advertiser";
  country?: string;
}): string {
  const params = new URLSearchParams({
    active_status: "active",
    ad_type: "all",
    country: (opts.country ?? "BR").toUpperCase(),
    media_type: "all",
  });
  if (opts.searchType === "advertiser" && /^\d{3,30}$/.test(opts.term.trim())) {
    params.set("view_all_page_id", opts.term.trim());
    params.set("search_type", "page");
  } else {
    params.set("q", opts.term.trim());
    params.set("search_type", "keyword_unordered");
  }
  return `${BASE}?${params.toString()}`;
}

export function adLibraryAdUrl(metaAdId: string): string {
  return `${BASE}?id=${encodeURIComponent(metaAdId)}`;
}

/** Extrai o ID do anúncio de um link da Biblioteca (…/ads/library/?id=123). */
export function extractMetaAdId(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = input.trim();
  if (/^\d{5,30}$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    if (!/(^|\.)facebook\.com$/.test(url.hostname)) return null;
    const id = url.searchParams.get("id");
    return id && /^\d{5,30}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** Extrai o ID da página do anunciante (view_all_page_id) de um link. */
export function extractPageId(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = input.trim();
  if (/^\d{3,30}$/.test(raw)) return raw;
  try {
    const id = new URL(raw).searchParams.get("view_all_page_id");
    return id && /^\d{3,30}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
