import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import {
  albumPhotos,
  albums,
  db,
  photos,
  getPresignedDownloadUrl,
} from "@portfolio/db";
import { DownloadVariantSchema } from "@portfolio/shared";
import { getAlbumAccessContextFromRequest } from "@/lib/album-access";
import {
  isLikelyBotRequest,
  isSameOriginBrowserRequest,
  recordAnalyticsEvent,
} from "@/lib/analytics";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NO_INDEX_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cache-Control": "no-store",
};

/**
 * Block GET scraping of download URLs — downloads must be triggered via POST
 * from an interactive button in the browser.
 */
export async function GET() {
  return NextResponse.json(
    { error: "Use POST from the photo page to download." },
    { status: 405, headers: NO_INDEX_HEADERS }
  );
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (isLikelyBotRequest(req) || !isSameOriginBrowserRequest(req)) {
    return NextResponse.json(
      { error: "Forbidden" },
      { status: 403, headers: NO_INDEX_HEADERS }
    );
  }

  const { id } = await context.params;

  let rawVariant: unknown = "original";
  try {
    const body = (await req.json()) as { variant?: unknown };
    if (body?.variant !== undefined) rawVariant = body.variant;
  } catch {
    // Allow empty body -> defaults to "original"
  }

  const parsedVariant = DownloadVariantSchema.safeParse(rawVariant);
  if (!parsedVariant.success) {
    return NextResponse.json(
      { error: "Invalid variant" },
      { status: 400, headers: NO_INDEX_HEADERS }
    );
  }

  const condition = UUID_REGEX.test(id)
    ? eq(photos.id, id)
    : eq(photos.slug, id);

  const [photo] = await db.select().from(photos).where(condition).limit(1);
  if (!photo || photo.status !== "READY") {
    return NextResponse.json(
      { error: "Photo not found" },
      { status: 404, headers: NO_INDEX_HEADERS }
    );
  }

  // Enforce private album access on photo downloads
  const linkedAlbums = await db
    .select({ id: albums.id, isPrivate: albums.isPrivate })
    .from(albumPhotos)
    .innerJoin(albums, eq(albumPhotos.albumId, albums.id))
    .where(eq(albumPhotos.photoId, photo.id));

  const privateAlbums = linkedAlbums.filter((a) => a.isPrivate);
  const publicAlbums = linkedAlbums.filter((a) => !a.isPrivate);
  if (privateAlbums.length > 0 && publicAlbums.length === 0) {
    const ctx = await getAlbumAccessContextFromRequest(req);
    const allowed =
      ctx.isAdmin ||
      privateAlbums.some((a) => ctx.unlockedAlbumIds.has(a.id));
    if (!allowed) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403, headers: NO_INDEX_HEADERS }
      );
    }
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
      { status: 409, headers: NO_INDEX_HEADERS }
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

  return NextResponse.json(
    { url: signedUrl, filename },
    { status: 200, headers: NO_INDEX_HEADERS }
  );
}
