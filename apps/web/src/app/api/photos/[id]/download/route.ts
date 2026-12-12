import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db, photos, getPresignedDownloadUrl } from "@portfolio/db";
import { DownloadVariantSchema } from "@portfolio/shared";
import { recordAnalyticsEvent } from "@/lib/analytics";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  const condition = UUID_REGEX.test(id)
    ? eq(photos.id, id)
    : eq(photos.slug, id);

  const [photo] = await db.select().from(photos).where(condition).limit(1);
  if (!photo || photo.status !== "READY") {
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

  await Promise.all([
    db
      .update(photos)
      .set({ downloadCount: sql`${photos.downloadCount} + 1` })
      .where(eq(photos.id, photo.id)),
    recordAnalyticsEvent(req, {
      eventType: "photo_download",
      path: `/foto/${photo.slug}`,
      photoId: photo.id,
      label: parsedVariant.data,
    }),
  ]);

  return NextResponse.redirect(signedUrl);
}
