/** Longevidade: sinal de persistência publicitária, NÃO prova de vendas. */
export const DEFAULT_LONGEVITY_BANDS = [
  { max: 7, label: "Até 7 dias" },
  { max: 30, label: "8 a 30 dias" },
  { max: 90, label: "31 a 90 dias" },
  { max: Infinity, label: "Mais de 90 dias" },
] as const;

const DAY = 24 * 60 * 60 * 1000;

export function daysBetween(from: Date | string | null | undefined, to: Date | string | null | undefined): number | null {
  if (!from || !to) return null;
  const a = new Date(from).getTime();
  const b = new Date(to).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.max(0, Math.floor((b - a) / DAY));
}

/** Dias ativo: usa a data de início informada pela Meta quando houver; senão a 1ª observação. */
export function activeDays(ad: {
  meta_start_date: string | null;
  first_observed_at: string | null;
  last_seen_active_at: string | null;
}): { days: number | null; basis: "meta" | "observado" | null } {
  if (!ad.last_seen_active_at) return { days: null, basis: null };
  if (ad.meta_start_date) return { days: daysBetween(ad.meta_start_date, ad.last_seen_active_at), basis: "meta" };
  if (ad.first_observed_at) return { days: daysBetween(ad.first_observed_at, ad.last_seen_active_at), basis: "observado" };
  return { days: null, basis: null };
}

export function longevityBand(days: number | null): string | null {
  if (days === null) return null;
  return DEFAULT_LONGEVITY_BANDS.find((b) => days <= b.max)?.label ?? null;
}
