import { describe, expect, it } from "vitest";
import {
  addMemberSchema,
  changeRoleSchema,
  firstError,
  formToObject,
  hasMinRole,
  loginSchema,
  signupSchema,
  workspaceNameSchema,
} from "@/lib/validation";

const WS = "3f0c1a8e-5b7d-4c2a-9e1f-0a1b2c3d4e5f";

describe("hasMinRole", () => {
  it("respeita a hierarquia owner > admin > analyst > viewer", () => {
    expect(hasMinRole("owner", "admin")).toBe(true);
    expect(hasMinRole("admin", "admin")).toBe(true);
    expect(hasMinRole("analyst", "admin")).toBe(false);
    expect(hasMinRole("viewer", "analyst")).toBe(false);
    expect(hasMinRole(null, "viewer")).toBe(false);
  });
});

describe("loginSchema", () => {
  it("normaliza o e-mail", () => {
    const r = loginSchema.parse({ email: "  Jose@Empresa.COM ", password: "x" });
    expect(r.email).toBe("jose@empresa.com");
  });
  it("rejeita e-mail inválido", () => {
    const r = loginSchema.safeParse({ email: "nao-e-email", password: "x" });
    expect(r.success).toBe(false);
    if (!r.success) expect(firstError(r.error)).toBe("E-mail inválido");
  });
});

describe("signupSchema", () => {
  const base = { fullName: "José", email: "a@b.com" };
  it("exige senha com 8+ caracteres, letras e números", () => {
    expect(signupSchema.safeParse({ ...base, password: "curta1" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, password: "somenteletras" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, password: "12345678" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...base, password: "senhaBoa123" }).success).toBe(true);
  });
});

describe("workspaceNameSchema", () => {
  it("remove espaços e valida tamanho", () => {
    expect(workspaceNameSchema.parse({ name: "  Empresa SST  " }).name).toBe("Empresa SST");
    expect(workspaceNameSchema.safeParse({ name: "a" }).success).toBe(false);
    expect(workspaceNameSchema.safeParse({ name: "x".repeat(81) }).success).toBe(false);
  });
});

describe("addMemberSchema / changeRoleSchema", () => {
  it("não permite convidar alguém direto como owner", () => {
    expect(addMemberSchema.safeParse({ workspaceId: WS, email: "a@b.com", role: "owner" }).success).toBe(false);
    expect(addMemberSchema.safeParse({ workspaceId: WS, email: "a@b.com", role: "analyst" }).success).toBe(true);
  });
  it("rejeita IDs inválidos e papéis desconhecidos", () => {
    expect(changeRoleSchema.safeParse({ workspaceId: "1", userId: WS, role: "admin" }).success).toBe(false);
    expect(changeRoleSchema.safeParse({ workspaceId: WS, userId: WS, role: "superuser" }).success).toBe(false);
  });
});

describe("formToObject", () => {
  it("ignora arquivos e mantém textos", () => {
    const fd = new FormData();
    fd.set("email", "a@b.com");
    fd.set("arquivo", new Blob(["x"]));
    expect(formToObject(fd)).toEqual({ email: "a@b.com" });
  });
});
