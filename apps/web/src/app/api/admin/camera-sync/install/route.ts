import { NextResponse } from "next/server";
import { extractBearerToken } from "@/lib/auth";
import { isAdminOrCameraSyncRequest } from "@/lib/camera-sync-auth";
import {
  buildMacInstallScript,
  CAMERA_WATCHER_SWIFT,
  SYNC_PROCESSOR_MJS,
} from "@/lib/camera-sync-templates";

function resolvePublicOrigin(req: Request): string {
  const url = new URL(req.url);
  const forwardedHost = req.headers.get("x-forwarded-host");
  const forwardedProto = req.headers.get("x-forwarded-proto") || "https";
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return url.origin;
}

export async function GET(req: Request) {
  if (!(await isAdminOrCameraSyncRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const file = url.searchParams.get("file") || "install";

  if (file === "swift") {
    return new NextResponse(CAMERA_WATCHER_SWIFT, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  if (file === "processor") {
    return new NextResponse(SYNC_PROCESSOR_MJS, {
      status: 200,
      headers: {
        "Content-Type": "text/javascript; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  const token =
    extractBearerToken(req) || url.searchParams.get("token")?.trim() || "";
  if (!token) {
    return NextResponse.json(
      { error: "Token de sync ausente para gerar o instalador." },
      { status: 400 }
    );
  }

  const cameraFilter = (
    url.searchParams.get("camera") ?? "FinePix S2980"
  ).slice(0, 80);
  const deleteAfterSync = url.searchParams.get("delete") !== "false";
  const fixInvalidDates = url.searchParams.get("fixDates") !== "false";
  const apiUrl = resolvePublicOrigin(req);

  const script = buildMacInstallScript({
    apiUrl,
    token,
    cameraFilter,
    deleteAfterSync,
    fixInvalidDates,
  });

  if (file === "command") {
    return new NextResponse(script, {
      status: 200,
      headers: {
        "Content-Type": "application/x-sh; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="Instalar-Portfolio-Camera-Sync.command"',
        "Cache-Control": "no-store",
      },
    });
  }

  return new NextResponse(script, {
    status: 200,
    headers: {
      "Content-Type": "text/x-shellscript; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
