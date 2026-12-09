"use server";

import { redirect } from "next/navigation";
import { env } from "@/env";
import { verifyPassword } from "@/lib/auth/password";
import { createSession, deleteSession } from "@/lib/auth/session";

export type LoginState = { error?: string } | undefined;

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const password = formData.get("password");
  if (typeof password !== "string" || password.length === 0) {
    return { error: "Informe a senha." };
  }

  const ok = await verifyPassword(password, env("auth").AUTH_PASSWORD_HASH);
  if (!ok) {
    // Pequeno atraso para dificultar força bruta.
    await new Promise((r) => setTimeout(r, 500));
    return { error: "Senha inválida." };
  }

  await createSession();
  redirect("/");
}

export async function logout(): Promise<void> {
  await deleteSession();
  redirect("/login");
}
