import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { adminConfig, db } from "@portfolio/db";
import { isAdminRequest } from "@/lib/auth";
import { isAdminOrCameraSyncRequest } from "@/lib/camera-sync-auth";

const CAMERA_SYNC_STATUS_KEY = "camera_sync_status";

const CameraSyncLiveStatusSchema = z.object({
  state: z.enum([
    "detecting",
    "downloading",
    "processing",
    "deleting",
    "done",
    "error",
  ]),
  cameraName: z.string().min(1).max(120),
  totalFiles: z.number().int().min(0).default(0),
  completedFiles: z.number().int().min(0).default(0),
  uploaded: z.number().int().min(0).default(0),
  duplicates: z.number().int().min(0).default(0),
  failed: z.number().int().min(0).default(0),
  deleted: z.number().int().min(0).default(0),
  currentFile: z.string().max(200).nullable().optional().default(null),
  message: z.string().max(400),
  updatedAt: z.string().optional(),
});

type CameraSyncLiveStatus = z.infer<typeof CameraSyncLiveStatusSchema>;

export async function GET(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [row] = await db
      .select({
        value: adminConfig.value,
        updatedAt: adminConfig.updatedAt,
      })
      .from(adminConfig)
      .where(eq(adminConfig.key, CAMERA_SYNC_STATUS_KEY))
      .limit(1);

    if (!row?.value) {
      return NextResponse.json({ status: null });
    }

    const parsed = CameraSyncLiveStatusSchema.safeParse(JSON.parse(row.value));
    if (!parsed.success) {
      return NextResponse.json({ status: null });
    }

    return NextResponse.json({
      status: {
        ...parsed.data,
        updatedAt: parsed.data.updatedAt ?? row.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("[camera-sync/status] GET failed:", err);
    return NextResponse.json({ status: null });
  }
}

export async function POST(req: Request) {
  if (!(await isAdminOrCameraSyncRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const parsed = CameraSyncLiveStatusSchema.parse(await req.json());
    const now = new Date();
    const payload: CameraSyncLiveStatus = {
      ...parsed,
      updatedAt: now.toISOString(),
    };

    await db
      .insert(adminConfig)
      .values({
        key: CAMERA_SYNC_STATUS_KEY,
        value: JSON.stringify(payload),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: adminConfig.key,
        set: {
          value: JSON.stringify(payload),
          updatedAt: now,
        },
      });

    return NextResponse.json({ ok: true, status: payload });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid status payload";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await db
    .delete(adminConfig)
    .where(eq(adminConfig.key, CAMERA_SYNC_STATUS_KEY));

  return NextResponse.json({ ok: true });
}
