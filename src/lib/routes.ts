/** Regras de rota usadas pelo proxy (funções puras, testadas). */

export const PUBLIC_PATHS = ["/", "/login", "/signup", "/auth/callback", "/auth/confirm"];

export function isProtectedPath(pathname: string): boolean {
  return pathname === "/app" || pathname.startsWith("/app/");
}

export function isAuthPage(pathname: string): boolean {
  return pathname === "/login" || pathname === "/signup";
}

/** Só aceita caminhos internos para evitar redirecionamento aberto. */
export function safeNextPath(next: string | null | undefined, fallback = "/app"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return fallback;
  }
  return next;
}
