import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth";
import {
  getStoredCameraSyncTokenHash,
  revokeCameraSyncToken,
  rotateCameraSyncToken,
} from "@/lib/camera-sync-auth";

export async function GET(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { hash, updatedAt } = await getStoredCameraSyncTokenHash();
  return NextResponse.json({
    configured: Boolean(hash),
    updatedAt: updatedAt ? updatedAt.toISOString() : null,
  });
}

export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { token, updatedAt } = await rotateCameraSyncToken();
    return NextResponse.json({
      token,
      updatedAt: updatedAt.toISOString(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Falha ao gerar token de sync";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await revokeCameraSyncToken();
  return NextResponse.json({ ok: true });
}
