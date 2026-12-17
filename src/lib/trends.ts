/**
 * Classificação "Em alta" a partir de duas janelas iguais de tempo.
 * Regras conservadoras: sem volume mínimo, o resultado é "dados insuficientes".
 */
export type ActivityRow = {
  segment_id: string;
  segment_name: string;
  segment_risk: "normal" | "high";
  current_ads: number;
  previous_ads: number;
  current_advertisers: number;
  current_observations: number;
};

export type TrendLabel = "emergente" | "crescente" | "estavel" | "declinio" | "insuficiente";

export const TREND_LABELS: Record<TrendLabel, string> = {
  emergente: "Emergente",
  crescente: "Crescente",
  estavel: "Estável",
  declinio: "Em declínio",
  insuficiente: "Dados insuficientes",
};

export const TREND_RULES = {
  minAds: 5,
  minAdvertisers: 2,
  growth: 0.3,
} as const;

export function classifyTrend(row: Pick<ActivityRow, "current_ads" | "previous_ads" | "current_advertisers">): TrendLabel {
  const cur = Number(row.current_ads);
  const prev = Number(row.previous_ads);
  const advertisers = Number(row.current_advertisers);
  const enough = (n: number) => n >= TREND_RULES.minAds;

  if (!enough(cur) && !enough(prev)) return "insuficiente";
  if (enough(cur) && advertisers < TREND_RULES.minAdvertisers) return "insuficiente";
  if (prev === 0) return enough(cur) ? "emergente" : "insuficiente";
  const change = (cur - prev) / prev;
  if (change >= TREND_RULES.growth) return "crescente";
  if (change <= -TREND_RULES.growth) return "declinio";
  return "estavel";
}

export function growthPercent(cur: number, prev: number): number | null {
  if (!prev) return null;
  return Math.round(((cur - prev) / prev) * 100);
}

/** Ordena: mais anúncios ativos no período atual primeiro. */
export function rankActivity(rows: ActivityRow[]): Array<ActivityRow & { trend: TrendLabel; growth: number | null }> {
  return rows
    .map((r) => ({
      ...r,
      current_ads: Number(r.current_ads),
      previous_ads: Number(r.previous_ads),
      current_advertisers: Number(r.current_advertisers),
      current_observations: Number(r.current_observations),
      trend: classifyTrend(r),
      growth: growthPercent(Number(r.current_ads), Number(r.previous_ads)),
    }))
    .sort((a, b) => b.current_ads - a.current_ads || b.current_advertisers - a.current_advertisers);
}
