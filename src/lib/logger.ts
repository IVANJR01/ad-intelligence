/**
 * Logger estruturado (JSON em uma linha), lido pelos logs da Vercel.
 * Nunca registre senhas, tokens ou chaves.
 */
type Level = "debug" | "info" | "warn" | "error";

const SENSITIVE = /pass(word)?|token|secret|key|authorization|cookie/i;

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SENSITIVE.test(k) ? "[redacted]" : redact(v, depth + 1);
  }
  return out;
}

function write(level: Level, event: string, context: Record<string, unknown> = {}) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...(redact(context) as Record<string, unknown>),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (event: string, ctx?: Record<string, unknown>) => write("debug", event, ctx),
  info: (event: string, ctx?: Record<string, unknown>) => write("info", event, ctx),
  warn: (event: string, ctx?: Record<string, unknown>) => write("warn", event, ctx),
  error: (event: string, ctx?: Record<string, unknown>) => write("error", event, ctx),
};

/** Traduz erros conhecidos do banco/Supabase em mensagens para o usuário. */
export function userMessageFromDbError(error: { code?: string; message?: string } | null | undefined): string {
  if (!error) return "Erro inesperado. Tente novamente.";
  switch (error.code) {
    case "42501":
      if (!error.message || /row-level security|permission denied/i.test(error.message)) {
        return "Você não tem permissão para esta ação.";
      }
      return error.message.trim();
    case "23514":
      return error.message?.includes("owner")
        ? "O workspace precisa ter pelo menos um proprietário."
        : "Dados inválidos.";
    case "23505":
      return error.message?.trim() || "Registro duplicado.";
    case "P0002":
      return error.message?.trim() || "Registro não encontrado.";
    default:
      return "Não foi possível concluir. Tente novamente.";
  }
}
