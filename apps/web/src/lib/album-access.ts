import { cookies } from "next/headers";
import {
  ADMIN_SESSION_COOKIE,
  constantTimeEqual,
  parseCookieValue,
  verifyAdminSessionToken,
} from "@/lib/auth";

export const ALBUM_ACCESS_COOKIE = "ja_album_access";
const ALBUM_COOKIE_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function getSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    "dev-insecure-session-secret-change-me"
  );
}

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacHex(message: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return toHex(sig);
}

export function generateAlbumShareToken(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return toHex(bytes.buffer);
}

export async function getUnlockedAlbumIds(
  rawCookieValue: string | undefined | null
): Promise<Set<string>> {
  const unlocked = new Set<string>();
  if (!rawCookieValue) return unlocked;

  const parts = rawCookieValue.split(".");
  if (parts.length !== 3) return unlocked;
  const [idsRaw, expStr, providedSig] = parts;
  if (!idsRaw || !expStr || !providedSig) return unlocked;

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return unlocked;
  }

  const expectedSig = await hmacHex(`${idsRaw}.${expStr}`, getSecret());
  if (!constantTimeEqual(providedSig, expectedSig)) {
    return unlocked;
  }

  for (const id of idsRaw.split(",")) {
    const trimmed = id.trim();
    if (trimmed) unlocked.add(trimmed);
  }
  return unlocked;
}

export async function createUnlockedAlbumsCookieValue(
  existingCookieValue: string | undefined | null,
  newAlbumId: string
): Promise<string> {
  const current = await getUnlockedAlbumIds(existingCookieValue);
  current.add(newAlbumId);
  const idsList = [...current].slice(-40).join(",");
  const exp = Math.floor(Date.now() / 1000) + ALBUM_COOKIE_TTL_SECONDS;
  const payload = `${idsList}.${exp}`;
  const sig = await hmacHex(payload, getSecret());
  return `${payload}.${sig}`;
}

export function getAlbumAccessCookieOptions() {
  return {
    name: ALBUM_ACCESS_COOKIE,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ALBUM_COOKIE_TTL_SECONDS,
  };
}

export interface AlbumAccessContext {
  isAdmin: boolean;
  unlockedAlbumIds: Set<string>;
}

export async function getAlbumAccessContextFromServerCookies(): Promise<AlbumAccessContext> {
  const store = await cookies();
  const adminToken = store.get(ADMIN_SESSION_COOKIE)?.value;
  const albumCookie = store.get(ALBUM_ACCESS_COOKIE)?.value;
  const [isAdmin, unlockedAlbumIds] = await Promise.all([
    verifyAdminSessionToken(adminToken),
    getUnlockedAlbumIds(albumCookie),
  ]);
  return { isAdmin, unlockedAlbumIds };
}

export async function getAlbumAccessContextFromRequest(
  req: Request
): Promise<AlbumAccessContext> {
  const cookieHeader = req.headers.get("cookie");
  const adminToken = parseCookieValue(cookieHeader, ADMIN_SESSION_COOKIE);
  const albumCookie = parseCookieValue(cookieHeader, ALBUM_ACCESS_COOKIE);
  const [isAdmin, unlockedAlbumIds] = await Promise.all([
    verifyAdminSessionToken(adminToken),
    getUnlockedAlbumIds(albumCookie),
  ]);
  return { isAdmin, unlockedAlbumIds };
}

export function hasAlbumAccess(
  album: { id: string; isPrivate: boolean; shareToken: string | null },
  ctx: AlbumAccessContext,
  providedShareToken?: string | null
): boolean {
  if (!album.isPrivate) return true;
  if (ctx.isAdmin) return true;
  if (ctx.unlockedAlbumIds.has(album.id)) return true;
  if (
    album.shareToken &&
    providedShareToken &&
    constantTimeEqual(providedShareToken.trim(), album.shareToken)
  ) {
    return true;
  }
  return false;
}
