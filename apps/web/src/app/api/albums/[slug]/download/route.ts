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
import {
  getAlbumAccessContextFromRequest,
  hasAlbumAccess,
} from "@/lib/album-access";
import {
  isLikelyBotRequest,
  isSameOriginBrowserRequest,
  recordAnalyticsEvent,
} from "@/lib/analytics";

const NO_INDEX_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cache-Control": "no-store",
};

export async function GET() {
  return NextResponse.json(
    { error: "Use POST from the album page to download." },
    { status: 405, headers: NO_INDEX_HEADERS }
  );
}

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  if (isLikelyBotRequest(req) || !isSameOriginBrowserRequest(req)) {
    return NextResponse.json(
      { error: "Forbidden" },
      { status: 403, headers: NO_INDEX_HEADERS }
    );
  }

  const { slug } = await context.params;
  let rawVariant: unknown = "original";
  try {
    const body = (await req.json()) as { variant?: unknown };
    if (body?.variant !== undefined) rawVariant = body.variant;
  } catch {
    // Default to "original"
  }

  const parsedVariant = DownloadVariantSchema.safeParse(rawVariant);
  if (!parsedVariant.success) {
    return NextResponse.json(
      { error: "Invalid variant" },
      { status: 400, headers: NO_INDEX_HEADERS }
    );
  }

  const [album] = await db
    .select()
    .from(albums)
    .where(eq(albums.slug, slug))
    .limit(1);

  if (!album) {
    return NextResponse.json(
      { error: "Album not found" },
      { status: 404, headers: NO_INDEX_HEADERS }
    );
  }

  if (album.isPrivate) {
    const ctx = await getAlbumAccessContextFromRequest(req);
    const allowed = hasAlbumAccess(
      { id: album.id, isPrivate: album.isPrivate, shareToken: album.shareToken },
      ctx
    );
    if (!allowed) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403, headers: NO_INDEX_HEADERS }
      );
    }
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

  return NextResponse.json(
    {
      albumSlug: album.slug,
      albumTitle: album.title,
      variant,
      files: files.map(({ filename, url }) => ({ filename, url })),
    },
    { status: 200, headers: NO_INDEX_HEADERS }
  );
}
