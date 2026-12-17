import { describe, expect, it } from "vitest";
import { adLibraryAdUrl, adLibrarySearchUrl, extractMetaAdId, extractPageId } from "@/lib/ad-library";
import { detectRiskSignals } from "@/lib/risk-signals";
import { csvToRecords, parseCsv } from "@/lib/csv";
import { classifyTrend, growthPercent, rankActivity } from "@/lib/trends";
import { activeDays, daysBetween, longevityBand } from "@/lib/persistence";
import { adInputSchema, csvRowToInput, toRegisterPayload } from "@/lib/ad-input";

describe("Biblioteca de Anúncios", () => {
  it("monta link de busca por palavra-chave no Brasil, ativos, todos os tipos", () => {
    const url = new URL(adLibrarySearchUrl({ term: "software sst" }));
    expect(url.hostname).toBe("www.facebook.com");
    expect(url.searchParams.get("q")).toBe("software sst");
    expect(url.searchParams.get("country")).toBe("BR");
    expect(url.searchParams.get("active_status")).toBe("active");
    expect(url.searchParams.get("ad_type")).toBe("all");
    expect(url.searchParams.get("media_type")).toBe("all");
  });
  it("monta link por anunciante quando recebe ID de página", () => {
    const url = new URL(adLibrarySearchUrl({ term: "123456789", searchType: "advertiser" }));
    expect(url.searchParams.get("view_all_page_id")).toBe("123456789");
  });
  it("extrai IDs de links", () => {
    expect(extractMetaAdId("https://www.facebook.com/ads/library/?id=987654321012")).toBe("987654321012");
    expect(extractMetaAdId("987654321012")).toBe("987654321012");
    expect(extractMetaAdId("https://evil.com/ads/library/?id=987654321012")).toBeNull();
    expect(extractMetaAdId("abc")).toBeNull();
    expect(extractPageId("https://www.facebook.com/ads/library/?view_all_page_id=112233")).toBe("112233");
    expect(adLibraryAdUrl("123456")).toContain("id=123456");
  });
});

describe("sinais de risco (heurísticos)", () => {
  it("detecta padrões típicos de ofertas black", () => {
    const s = detectRiskSignals("Perca 10 kg em 7 dias com o método secreto! Resultado garantido. Só hoje!");
    expect(s).toEqual(expect.arrayContaining(["resultado_rapido", "segredo", "promessa_garantida", "urgencia"]));
    expect(detectRiskSignals("Ganhe R$ 500 por dia sem sair de casa")).toContain("dinheiro_facil");
    expect(detectRiskSignals("Jogue no tigrinho")).toContain("apostas");
  });
  it("não marca anúncio comum de SST", () => {
    expect(detectRiskSignals("Sistema de gestão de EPIs, PGR e PCMSO. Teste grátis.")).toEqual([]);
    expect(detectRiskSignals(null, undefined, "")).toEqual([]);
  });
});

describe("CSV", () => {
  it("lida com aspas, vírgulas e quebras de linha", () => {
    const rows = parseCsv('a,b\n"x, y","linha1\nlinha2"\n"aspas ""duplas""",z\n');
    expect(rows).toEqual([["a", "b"], ["x, y", "linha1\nlinha2"], ['aspas "duplas"', "z"]]);
  });
  it("detecta ponto e vírgula (Excel BR) e normaliza cabeçalhos", () => {
    const recs = csvToRecords("\uFEFFAnunciante;Título;Link do Anúncio\nSST Fácil;Teste;https://x\n");
    expect(recs).toEqual([{ anunciante: "SST Fácil", titulo: "Teste", link_do_anuncio: "https://x" }]);
  });
  it("ignora linhas vazias", () => {
    expect(parseCsv("a\n\n\nb\n")).toEqual([["a"], ["b"]]);
  });
});

describe("Em alta", () => {
  it("exige volume mínimo", () => {
    expect(classifyTrend({ current_ads: 3, previous_ads: 1, current_advertisers: 3 })).toBe("insuficiente");
    expect(classifyTrend({ current_ads: 8, previous_ads: 0, current_advertisers: 1 })).toBe("insuficiente");
  });
  it("classifica emergente, crescente, estável e declínio", () => {
    expect(classifyTrend({ current_ads: 6, previous_ads: 0, current_advertisers: 3 })).toBe("emergente");
    expect(classifyTrend({ current_ads: 13, previous_ads: 10, current_advertisers: 4 })).toBe("crescente");
    expect(classifyTrend({ current_ads: 11, previous_ads: 10, current_advertisers: 4 })).toBe("estavel");
    expect(classifyTrend({ current_ads: 2, previous_ads: 10, current_advertisers: 2 })).toBe("declinio");
  });
  it("calcula crescimento e ordena", () => {
    expect(growthPercent(15, 10)).toBe(50);
    expect(growthPercent(5, 0)).toBeNull();
    const ranked = rankActivity([
      { segment_id: "a", segment_name: "A", segment_risk: "normal", current_ads: 2, previous_ads: 0, current_advertisers: 1, current_observations: 2 },
      { segment_id: "b", segment_name: "B", segment_risk: "high", current_ads: 9, previous_ads: 3, current_advertisers: 5, current_observations: 12 },
    ]);
    expect(ranked[0].segment_id).toBe("b");
    expect(ranked[0].trend).toBe("crescente");
  });
});

describe("persistência", () => {
  it("usa a data da Meta quando houver, senão a 1ª observação", () => {
    expect(activeDays({ meta_start_date: "2026-11-01", first_observed_at: "2026-12-01T00:00:00Z", last_seen_active_at: "2026-12-11T00:00:00Z" }))
      .toEqual({ days: 40, basis: "meta" });
    expect(activeDays({ meta_start_date: null, first_observed_at: "2026-12-01T00:00:00Z", last_seen_active_at: "2026-12-11T00:00:00Z" }))
      .toEqual({ days: 10, basis: "observado" });
    expect(activeDays({ meta_start_date: null, first_observed_at: null, last_seen_active_at: null }).days).toBeNull();
  });
  it("faixas de longevidade", () => {
    expect(longevityBand(3)).toBe("Até 7 dias");
    expect(longevityBand(45)).toBe("31 a 90 dias");
    expect(longevityBand(400)).toBe("Mais de 90 dias");
    expect(daysBetween("x", "y")).toBeNull();
  });
});

describe("entrada de anúncio", () => {
  it("valida campos mínimos", () => {
    expect(adInputSchema.safeParse({ body: "x" }).success).toBe(false);
    expect(adInputSchema.safeParse({ advertiser_name: "A" }).success).toBe(false);
    expect(adInputSchema.safeParse({ advertiser_name: "A", ad_ref: "https://evil.com/?id=1" }).success).toBe(false);
    expect(adInputSchema.safeParse({ advertiser_name: "A", body: "texto" }).success).toBe(true);
  });
  it("aceita data brasileira e gera payload com IDs e sinais", () => {
    const parsed = adInputSchema.parse({
      advertiser_name: "Oferta X",
      ad_ref: "https://www.facebook.com/ads/library/?id=1234567890",
      advertiser_ref: "https://www.facebook.com/ads/library/?view_all_page_id=55555",
      body: "Perca 5 kg em 10 dias",
      meta_start_date: "05/12/2026",
      platforms: ["facebook"],
    });
    const p = toRegisterPayload(parsed, "manual");
    expect(p.meta_ad_id).toBe("1234567890");
    expect(p.meta_page_id).toBe("55555");
    expect(p.meta_start_date).toBe("2026-12-05");
    expect(p.risk_flags).toContain("resultado_rapido");
    expect(p.source).toBe("manual");
  });
  it("converte linha de CSV em PT", () => {
    const input = csvRowToInput({
      anunciante: "SST Fácil", id_anuncio: "1234567890", texto: "Gestão de EPI", formato: "Vídeo",
      plataformas: "Facebook|Instagram", data_inicio: "2026-11-01T10:00:00",
    });
    const parsed = adInputSchema.parse(input);
    expect(parsed.format).toBe("video");
    expect(parsed.platforms).toEqual(["facebook", "instagram"]);
    expect(parsed.meta_start_date).toBe("2026-11-01");
  });
});
