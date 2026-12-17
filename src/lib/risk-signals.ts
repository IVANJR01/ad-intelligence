/**
 * Sinais HEURÍSTICOS de ofertas de alto risco ("black"), detectados no texto.
 * Servem para filtrar e estudar o mercado. NÃO provam fraude nem ilegalidade:
 * a interface sempre apresenta como "sinais".
 */
export const RISK_SIGNALS = {
  promessa_garantida: "Promessa de resultado garantido",
  resultado_rapido: "Resultado rápido/milagroso",
  dinheiro_facil: "Dinheiro fácil",
  urgencia: "Urgência ou escassez",
  antes_depois: "Antes e depois",
  saude_milagrosa: "Alegação de cura/saúde",
  apostas: "Apostas/cassino",
  segredo: "Método secreto/proibido",
} as const;

export type RiskSignal = keyof typeof RISK_SIGNALS;

const PATTERNS: Record<RiskSignal, RegExp[]> = {
  promessa_garantida: [/\b(100\s?%|totalmente)\s+garantid[oa]/, /\bresultado(s)?\s+garantido(s)?/, /\bgarantia\s+de\s+resultado/],
  resultado_rapido: [
    /\b(perca|perder|elimine|eliminar)\s+\d+\s?(kg|quilos)/,
    /\bem\s+(apenas\s+)?\d+\s+(dias|horas|minutos)\b/,
    /\bmilagr(e|os[oa])/,
  ],
  dinheiro_facil: [
    /\bganhe?\s+(at[eé]\s+)?r\$\s?\d/,
    /\br\$\s?\d[\d.,]*\s+por\s+(dia|semana)/,
    /\bdinheiro\s+(f[aá]cil|r[aá]pido)/,
    /\brenda\s+extra\s+de\s+r\$/,
    /\bsem\s+sair\s+de\s+casa\b.*\br\$/,
  ],
  urgencia: [/\b[uú]ltimas?\s+(unidades|vagas|horas)/, /\bs[oó]\s+hoje\b/, /\bvai\s+sair\s+do\s+ar/, /\bacaba\s+(hoje|em)\b/],
  antes_depois: [/\bantes\s+e\s+depois\b/],
  saude_milagrosa: [/\bcura\s+(definitiva|natural)?/, /\bcurar?\s+(diabetes|press[aã]o|ansiedade|calv[ií]cie)/, /\bm[eé]dicos\s+(odeiam|n[aã]o\s+querem)/],
  apostas: [/\b(aposta|apostas|cassino|bet|slots?|tigrinho|roleta)\b/],
  segredo: [/\bm[eé]todo\s+(secreto|proibido)/, /\bsegredo\s+que\b/, /\bningu[eé]m\s+te\s+conta/],
};

export function detectRiskSignals(...texts: Array<string | null | undefined>): RiskSignal[] {
  const text = texts.filter(Boolean).join(" \n ").toLowerCase();
  if (!text.trim()) return [];
  return (Object.keys(PATTERNS) as RiskSignal[]).filter((k) => PATTERNS[k].some((re) => re.test(text)));
}
