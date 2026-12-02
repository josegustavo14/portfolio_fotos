import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  photos,
  createMultipartUpload,
  getMultipartPartUrl,
  completeMultipartUpload,
} from "@portfolio/db";
import { isAdminRequest } from "@/lib/auth";

const PART_SIZE = 5 * 1024 * 1024; // 5 MB S3/R2 minimum multipart size

const InitSchema = z.object({
  action: z.literal("init"),
  filename: z.string().min(1),
  contentType: z.string().min(1),
  fileSize: z.number().int().positive(),
});

const CompleteSchema = z.object({
  action: z.literal("complete"),
  photoId: z.string().uuid(),
  uploadId: z.string().min(1),
  key: z.string().min(1),
  filename: z.string().min(1),
  parts: z.array(
    z.object({
      PartNumber: z.number().int().positive(),
      ETag: z.string().min(1),
    })
  ),
});

const RequestSchema = z.discriminatedUnion("action", [InitSchema, CompleteSchema]);

export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = RequestSchema.parse(await req.json());

    if (body.action === "init") {
      const safeBase = body.filename
        .replace(/\.[^.]+$/, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const slug = `${safeBase || "foto"}-${Date.now().toString(36)}`;

      const [inserted] = await db
        .insert(photos)
        .values({
          slug,
          title: body.filename.replace(/\.[^.]+$/, ""),
          originalFilename: body.filename,
          status: "UPLOADING",
          fileSizeBytes: body.fileSize,
        })
        .returning({ id: photos.id });

      if (!inserted) {
        return NextResponse.json(
          { error: "Failed to create photo record" },
          { status: 500 }
        );
      }

      const key = `staging/${inserted.id}/${body.filename}`;
      const { uploadId } = await createMultipartUpload(key, body.contentType);
      const partCount = Math.max(1, Math.ceil(body.fileSize / PART_SIZE));

      const parts = await Promise.all(
        Array.from({ length: partCount }, async (_, idx) => ({
          partNumber: idx + 1,
          url: await getMultipartPartUrl(key, uploadId, idx + 1),
        }))
      );

      return NextResponse.json({
        photoId: inserted.id,
        uploadId,
        key,
        partSize: PART_SIZE,
        parts,
      });
    }

    await completeMultipartUpload(body.key, body.uploadId, body.parts);

    // Enqueue directly in PostgreSQL (status = QUEUED) for the on-demand local Mac worker
    await db
      .update(photos)
      .set({
        status: "QUEUED",
        r2StagingKey: body.key,
        originalFilename: body.filename,
        updatedAt: new Date(),
      })
      .where(eq(photos.id, body.photoId));

    return NextResponse.json({ ok: true, photoId: body.photoId, status: "QUEUED" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
