import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, photos, getPresignedDownloadUrl } from "@portfolio/db";
import { DownloadVariantSchema } from "@portfolio/shared";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const parsedVariant = DownloadVariantSchema.safeParse(
    searchParams.get("variant") ?? "original"
  );

  if (!parsedVariant.success) {
    return NextResponse.json({ error: "Invalid variant" }, { status: 400 });
  }

  const [photo] = await db.select().from(photos).where(eq(photos.id, id)).limit(1);
  if (!photo) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  const key =
    parsedVariant.data === "4k"
      ? photo.r2Download4kKey
      : parsedVariant.data === "web"
        ? photo.r2DownloadWebKey
        : photo.r2DownloadFullKey;

  if (!key) {
    return NextResponse.json(
      { error: "Download variant not ready yet" },
      { status: 409 }
    );
  }

  const filename = `jose-alencar-${photo.slug}-${parsedVariant.data}.jpg`;
  const signedUrl = await getPresignedDownloadUrl(key, filename);

  await db
    .update(photos)
    .set({ downloadCount: sql`${photos.downloadCount} + 1` })
    .where(eq(photos.id, photo.id));

  return NextResponse.redirect(signedUrl);
}
