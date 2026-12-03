import { eq } from "drizzle-orm";
import { adminConfig, db } from "@portfolio/db";
import {
  constantTimeEqual,
  createCameraSyncToken,
  extractBearerToken,
  isAdminRequest,
  sha256Hex,
  verifyCameraSyncTokenSignature,
} from "@/lib/auth";

export const CAMERA_SYNC_TOKEN_HASH_KEY = "camera_sync_token_sha256";

export async function getStoredCameraSyncTokenHash(): Promise<{
  hash: string | null;
  updatedAt: Date | null;
}> {
  try {
    const [row] = await db
      .select({
        value: adminConfig.value,
        updatedAt: adminConfig.updatedAt,
      })
      .from(adminConfig)
      .where(eq(adminConfig.key, CAMERA_SYNC_TOKEN_HASH_KEY))
      .limit(1);

    if (row?.value) {
      return {
        hash: row.value.trim().toLowerCase(),
        updatedAt: row.updatedAt,
      };
    }
  } catch (err) {
    console.error("[camera-sync-auth] Failed reading admin_config:", err);
  }

  return { hash: null, updatedAt: null };
}

export async function verifyCameraSyncToken(
  token: string | undefined | null
): Promise<boolean> {
  if (!token) return false;
  const sigValid = await verifyCameraSyncTokenSignature(token);
  if (!sigValid) return false;

  const { hash: storedHash } = await getStoredCameraSyncTokenHash();
  if (!storedHash) return false;

  const candidateHash = await sha256Hex(token);
  return constantTimeEqual(candidateHash, storedHash);
}

/**
 * Authorizes either a normal browser admin session cookie OR a valid, non-revoked
 * Camera Sync Bearer token (scoped strictly to upload check, upload/publish, and installer).
 */
export async function isAdminOrCameraSyncRequest(
  req: Request
): Promise<boolean> {
  if (await isAdminRequest(req)) return true;

  const bearer = extractBearerToken(req);
  if (!bearer) return false;

  return verifyCameraSyncToken(bearer);
}

export async function rotateCameraSyncToken(): Promise<{
  token: string;
  updatedAt: Date;
}> {
  const token = await createCameraSyncToken();
  const hash = await sha256Hex(token);
  const now = new Date();

  await db
    .insert(adminConfig)
    .values({
      key: CAMERA_SYNC_TOKEN_HASH_KEY,
      value: hash,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: adminConfig.key,
      set: {
        value: hash,
        updatedAt: now,
      },
    });

  return { token, updatedAt: now };
}

export async function revokeCameraSyncToken(): Promise<void> {
  await db
    .delete(adminConfig)
    .where(eq(adminConfig.key, CAMERA_SYNC_TOKEN_HASH_KEY));
}
