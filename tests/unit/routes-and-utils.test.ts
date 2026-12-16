import { describe, expect, it } from "vitest";
import { isAuthPage, isProtectedPath, safeNextPath } from "@/lib/routes";
import { pickActiveWorkspace } from "@/lib/workspace-utils";
import { getPublicEnv } from "@/lib/env";
import { redact, userMessageFromDbError } from "@/lib/logger";

describe("rotas", () => {
  it("protege somente /app", () => {
    expect(isProtectedPath("/app")).toBe(true);
    expect(isProtectedPath("/app/settings/members")).toBe(true);
    expect(isProtectedPath("/application")).toBe(false);
    expect(isProtectedPath("/login")).toBe(false);
  });
  it("identifica páginas de login", () => {
    expect(isAuthPage("/login")).toBe(true);
    expect(isAuthPage("/signup")).toBe(true);
    expect(isAuthPage("/app")).toBe(false);
  });
  it("bloqueia redirecionamento aberto", () => {
    expect(safeNextPath("/app/settings")).toBe("/app/settings");
    expect(safeNextPath("https://malicioso.com")).toBe("/app");
    expect(safeNextPath("//malicioso.com")).toBe("/app");
    expect(safeNextPath("/\\malicioso.com")).toBe("/app");
    expect(safeNextPath(null)).toBe("/app");
  });
});

describe("pickActiveWorkspace", () => {
  const list = [
    { id: "a", name: "A", role: "owner" as const },
    { id: "b", name: "B", role: "viewer" as const },
  ];
  it("usa o preferido se o usuário ainda for membro", () => {
    expect(pickActiveWorkspace(list, "b")?.id).toBe("b");
  });
  it("cai no primeiro se o preferido não existe mais", () => {
    expect(pickActiveWorkspace(list, "removido")?.id).toBe("a");
  });
  it("retorna null sem workspaces", () => {
    expect(pickActiveWorkspace([], "a")).toBeNull();
  });
});

describe("getPublicEnv", () => {
  it("explica o que falta", () => {
    expect(() => getPublicEnv({})).toThrow(/Configuração inválida/);
  });
  it("aceita configuração válida", () => {
    const env = getPublicEnv({
      NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_1234567890abcdef",
    });
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe("https://abc.supabase.co");
  });
});

describe("logger", () => {
  it("esconde campos sensíveis", () => {
    expect(redact({ email: "a", password: "x", nested: { accessToken: "t" } })).toEqual({
      email: "a",
      password: "[redacted]",
      nested: { accessToken: "[redacted]" },
    });
  });
  it("traduz erros do banco", () => {
    expect(userMessageFromDbError({ code: "42501", message: "new row violates row-level security policy" })).toBe(
      "Você não tem permissão para esta ação.",
    );
    expect(userMessageFromDbError({ code: "42501", message: "Apenas um owner pode alterar o papel de owner." })).toBe(
      "Apenas um owner pode alterar o papel de owner.",
    );
    expect(userMessageFromDbError({ code: "23514", message: "O workspace precisa ter pelo menos um owner." })).toBe(
      "O workspace precisa ter pelo menos um proprietário.",
    );
    expect(userMessageFromDbError(null)).toBe("Erro inesperado. Tente novamente.");
  });
});
