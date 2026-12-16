"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { firstError, formToObject, loginSchema, signupSchema } from "@/lib/validation";
import { logger } from "@/lib/logger";
import { safeNextPath } from "@/lib/routes";
import type { ActionState } from "@/lib/action-state";

export async function loginAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse(formToObject(form));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    logger.warn("auth.login_failed", { code: error.code });
    if (error.code === "email_not_confirmed") {
      return { error: "Confirme seu e-mail antes de entrar (veja sua caixa de entrada)." };
    }
    return { error: "E-mail ou senha incorretos." };
  }

  logger.info("auth.login_ok");
  redirect(safeNextPath(form.get("next")?.toString()));
}

export async function signupAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = signupSchema.safeParse(formToObject(form));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${origin}/auth/callback?next=/app/onboarding`,
    },
  });

  if (error) {
    logger.warn("auth.signup_failed", { code: error.code });
    if (error.code === "weak_password") return { error: "Senha fraca. Use uma senha mais forte." };
    return { error: "Não foi possível criar a conta. Tente novamente." };
  }

  logger.info("auth.signup_ok");
  if (data.session) redirect("/app/onboarding");
  return { success: "Conta criada! Enviamos um e-mail de confirmação. Clique no link para entrar." };
}
