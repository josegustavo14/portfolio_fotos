import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { adminConfig, db } from "@portfolio/db";
import {
  ADMIN_SESSION_COOKIE,
  constantTimeEqual,
  createAdminSessionToken,
  getSessionCookieOptions,
  isAdminRequest,
  sha256Hex,
} from "@/lib/auth";

const ADMIN_HASH_KEY = "admin_password_sha256";

const LoginSchema = z.object({
  password: z.string().min(1),
});

async function getStoredAdminPasswordHash(): Promise<string | null> {
  try {
    const [row] = await db
      .select({ value: adminConfig.value })
      .from(adminConfig)
      .where(eq(adminConfig.key, ADMIN_HASH_KEY))
      .limit(1);
    if (row?.value) {
      return row.value.trim().toLowerCase();
    }
  } catch (err) {
    console.error("[admin/auth] Failed reading admin_config:", err);
  }

  const envHash = process.env.ADMIN_PASSWORD_SHA256?.trim().toLowerCase();
  return envHash || null;
}

export async function GET(req: Request) {
  const authenticated = await isAdminRequest(req);
  return NextResponse.json({ authenticated });
}

export async function POST(req: Request) {
  try {
    const body = LoginSchema.parse(await req.json());
    const storedHash = await getStoredAdminPasswordHash();

    if (!storedHash) {
      return NextResponse.json(
        { error: "Hash de senha do admin não configurado no banco" },
        { status: 503 }
      );
    }

    const candidateHash = await sha256Hex(body.password);
    if (!constantTimeEqual(candidateHash, storedHash)) {
      return NextResponse.json({ error: "Senha incorreta" }, { status: 401 });
    }

    const token = await createAdminSessionToken();
    const res = NextResponse.json({ ok: true });
    res.cookies.set({
      ...getSessionCookieOptions(),
      value: token,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: "Requisição inválida" },
      { status: 400 }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set({
    name: ADMIN_SESSION_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
