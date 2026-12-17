import { z } from "zod";


export const ROLES = ["owner", "admin", "analyst", "viewer"] as const;
export type WorkspaceRole = (typeof ROLES)[number];

export const ROLE_LABELS: Record<WorkspaceRole, string> = {
  owner: "Proprietário",
  admin: "Administrador",
  analyst: "Analista",
  viewer: "Leitor",
};

const ROLE_RANK: Record<WorkspaceRole, number> = { owner: 4, admin: 3, analyst: 2, viewer: 1 };

/** Mesmo critério da função SQL public.role_rank. */
export function hasMinRole(role: WorkspaceRole | null | undefined, min: WorkspaceRole): boolean {
  if (!role) return false;
  return ROLE_RANK[role] >= ROLE_RANK[min];
}

const email = z.string().trim().toLowerCase().pipe(z.email({ message: "E-mail inválido" }));

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Informe a senha"),
});

export const signupSchema = z.object({
  fullName: z.string().trim().min(2, "Informe seu nome").max(120, "Nome muito longo"),
  email,
  password: z
    .string()
    .min(8, "A senha precisa ter pelo menos 8 caracteres")
    .max(72, "A senha pode ter no máximo 72 caracteres")
    .regex(/[A-Za-z]/, "A senha precisa ter letras")
    .regex(/[0-9]/, "A senha precisa ter números"),
});

export const workspaceNameSchema = z.object({
  name: z.string().trim().min(2, "O nome precisa ter pelo menos 2 caracteres").max(80, "Nome muito longo"),
});

export const addMemberSchema = z.object({
  workspaceId: z.uuid(),
  email,
  role: z.enum(ROLES).refine((r) => r !== "owner", "Use a troca de papel para definir outro proprietário"),
});

export const changeRoleSchema = z.object({
  workspaceId: z.uuid(),
  userId: z.uuid(),
  role: z.enum(ROLES),
});

export const removeMemberSchema = z.object({
  workspaceId: z.uuid(),
  userId: z.uuid(),
});

/** Converte FormData em objeto simples para validar com zod. */
export function formToObject(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  form.forEach((value, key) => {
    if (typeof value === "string") out[key] = value;
  });
  return out;
}

/** Primeira mensagem de erro, para mostrar ao usuário. */
export function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Dados inválidos";
}

/** "Segurança do Trabalho" -> "seguranca-do-trabalho" */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}
