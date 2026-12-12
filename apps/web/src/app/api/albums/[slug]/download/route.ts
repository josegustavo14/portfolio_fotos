import { NextResponse } from "next/server";
import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  albumPhotos,
  albums,
  db,
  getPresignedDownloadUrl,
  photos,
} from "@portfolio/db";
import { DownloadVariantSchema } from "@portfolio/shared";
import { recordAnalyticsEvent } from "@/lib/analytics";

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(req.url);
  const parsedVariant = DownloadVariantSchema.safeParse(
    searchParams.get("variant") ?? "original"
  );

  if (!parsedVariant.success) {
    return NextResponse.json({ error: "Invalid variant" }, { status: 400 });
  }

  const [album] = await db
    .select()
    .from(albums)
    .where(eq(albums.slug, slug))
    .limit(1);

  if (!album) {
    return NextResponse.json({ error: "Album not found" }, { status: 404 });
  }

  const linked = await db
    .select({ photo: photos })
    .from(albumPhotos)
    .innerJoin(photos, eq(albumPhotos.photoId, photos.id))
    .where(eq(albumPhotos.albumId, album.id))
    .orderBy(asc(albumPhotos.sortOrder), desc(photos.createdAt));

  const readyPhotos = linked
    .map((l) => l.photo)
    .filter((p) => p.status === "READY");

  const variant = parsedVariant.data;

  const files = (
    await Promise.all(
      readyPhotos.map(async (photo, idx) => {
        const key =
          variant === "4k"
            ? photo.r2Download4kKey
            : variant === "web"
              ? photo.r2DownloadWebKey
              : photo.r2DownloadFullKey;

        if (!key) return null;

        const indexPrefix = String(idx + 1).padStart(2, "0");
        const filename = `${indexPrefix}-${photo.slug}.jpg`;
        const url = await getPresignedDownloadUrl(key, filename, 600);
        return { id: photo.id, filename, url };
      })
    )
  ).filter(
    (f): f is { id: string; filename: string; url: string } => f !== null
  );

  if (files.length > 0) {
    await Promise.all([
      db
        .update(photos)
        .set({ downloadCount: sql`${photos.downloadCount} + 1` })
        .where(
          inArray(
            photos.id,
            files.map((f) => f.id)
          )
        ),
      recordAnalyticsEvent(req, {
        eventType: "album_download",
        path: `/albuns/${album.slug}`,
        albumId: album.id,
        label: variant,
      }),
    ]);
  }

  return NextResponse.json({
    albumSlug: album.slug,
    albumTitle: album.title,
    variant,
    files: files.map(({ filename, url }) => ({ filename, url })),
  });
}
