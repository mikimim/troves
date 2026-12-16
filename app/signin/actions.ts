"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  AUTH_COOKIE_MAX_AGE,
  AUTH_COOKIE_NAME,
  sessionToken,
} from "@/lib/site-auth";

// Only allow relative paths on the same origin so a crafted ?next=
// query can't open-redirect anywhere else.
function safeNext(raw: string | null | undefined): string {
  if (!raw) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

export async function signin(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const next = safeNext(String(formData.get("next") ?? ""));
  const expected = process.env.SITE_PASSWORD;

  // If no SITE_PASSWORD is set (dev), just forward the user along.
  if (!expected) redirect(next);

  if (password !== expected) {
    const qs = new URLSearchParams({ error: "1" });
    if (next !== "/") qs.set("next", next);
    redirect(`/signin?${qs.toString()}`);
  }

  const token = await sessionToken(expected);
  const jar = await cookies();
  jar.set({
    name: AUTH_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: AUTH_COOKIE_MAX_AGE,
    path: "/",
  });
  redirect(next);
}
