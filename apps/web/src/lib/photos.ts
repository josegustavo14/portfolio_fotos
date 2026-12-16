import { asc, desc, eq, inArray } from "drizzle-orm";
import { thumbHashToDataURL } from "thumbhash";
import {
  albums,
  albumPhotos,
  db,
  getPublicAssetUrl,
  photos,
  type PhotoRow,
} from "@portfolio/db";
import {
  dailyShuffle,
  getDailyDateKey,
  type ColorSwatch,
  type ExifData,
  type HistogramData,
} from "@portfolio/shared";
import type { AlbumAccessContext } from "@/lib/album-access";

export interface PublicPhoto {
  id: string;
  slug: string;
  title: string;
  width: number;
  height: number;
  fileSizeBytes: number | null;
  contentHash: string | null;
  thumbhash: string | null;
  placeholderDataUrl: string | null;
  exif: ExifData | null;
  luminance: number;
  dominantHue: number;
  dominantHex: string;
  palette: ColorSwatch[];
  histogram: HistogramData | null;
  aiCaption: string | null;
  aiTags: string[];
  downloadCount: number;
  createdAt: string;
  urls: {
    avif640: string | null;
    avif1280: string | null;
    avif2400: string | null;
    webp640: string | null;
    webp960: string | null;
    webp1280: string | null;
    webp2400: string | null;
    ogJpeg: string | null;
  };
  albums: { id: string; slug: string; title: string }[];
}

export interface PublicAlbum {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  slideshowIntervalSec: number;
  sortOrder: number;
  isPrivate: boolean;
  hasPassword: boolean;
  photoCount: number;
  year: string;
  coverPhoto: PublicPhoto | null;
  palette: string[];
}

export interface AlbumAccessMeta {
  id: string;
  isPrivate: boolean;
  hasPassword: boolean;
  shareToken: string | null;
}

function decodeThumbHashSsr(base64: string | null): string | null {
  if (!base64) return null;
  try {
    const bytes = new Uint8Array(Buffer.from(base64, "base64"));
    return thumbHashToDataURL(bytes);
  } catch {
    return null;
  }
}

export function mapPhotoRowToPublic(
  row: PhotoRow,
  linkedAlbums: { id: string; slug: string; title: string }[] = []
): PublicPhoto {
  const v = row.r2Variants;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    width: row.width ?? 1600,
    height: row.height ?? 1200,
    fileSizeBytes: row.fileSizeBytes ?? null,
    contentHash: row.contentHash ?? null,
    thumbhash: row.thumbhash ?? null,
    placeholderDataUrl: decodeThumbHashSsr(row.thumbhash ?? null),
    exif: row.exif ?? null,
    luminance: row.luminance ?? 0.5,
    dominantHue: row.dominantHue ?? 0,
    dominantHex: row.dominantHex ?? "#27272C",
    palette: row.palette ?? [],
    histogram: row.histogram ?? null,
    aiCaption: row.aiCaption ?? null,
    aiTags: row.aiTags ?? [],
    downloadCount: row.downloadCount,
    createdAt: row.createdAt.toISOString(),
    urls: {
      avif640: v?.avif640 ? getPublicAssetUrl(v.avif640) : null,
      avif1280: v?.avif1280 ? getPublicAssetUrl(v.avif1280) : null,
      avif2400: v?.avif2400 ? getPublicAssetUrl(v.avif2400) : null,
      webp640: v?.webp640 ? getPublicAssetUrl(v.webp640) : null,
      webp960: v?.webp960 ? getPublicAssetUrl(v.webp960) : null,
      webp1280: v?.webp1280 ? getPublicAssetUrl(v.webp1280) : null,
      webp2400: v?.webp2400 ? getPublicAssetUrl(v.webp2400) : null,
      ogJpeg: row.r2DownloadWebKey
        ? getPublicAssetUrl(row.r2DownloadWebKey)
        : v?.webp1280
          ? getPublicAssetUrl(v.webp1280)
          : v?.webp960
            ? getPublicAssetUrl(v.webp960)
            : null,
    },
    albums: linkedAlbums,
  };
}

/**
 * Builds an Open Graph image descriptor using JPEG (WhatsApp/iMessage/Telegram safe)
 * with accurate dimensions scaled to the 1920px web JPEG bounding box.
 */
export function buildPhotoOgImage(
  photo: PublicPhoto | null | undefined,
  alt?: string
): {
  url: string;
  width: number;
  height: number;
  alt: string;
  type?: string;
} | null {
  if (!photo) return null;
  const url = photo.urls.ogJpeg ?? photo.urls.webp1280 ?? photo.urls.webp960;
  if (!url) return null;

  const srcW = photo.width > 0 ? photo.width : 1600;
  const srcH = photo.height > 0 ? photo.height : 1200;
  const longest = Math.max(srcW, srcH);
  const scale = longest > 1920 ? 1920 / longest : 1;

  return {
    url,
    width: Math.max(1, Math.round(srcW * scale)),
    height: Math.max(1, Math.round(srcH * scale)),
    alt: alt ?? photo.title,
    type: url.toLowerCase().endsWith(".jpg") ? "image/jpeg" : undefined,
  };
}

export function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export function formatPtDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d
    .toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
    .replace(/\./g, "")
    .toUpperCase();
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getReadyPhotos(): Promise<PublicPhoto[]> {
  try {
    const rows = await db
      .select()
      .from(photos)
      .where(eq(photos.status, "READY"))
      .orderBy(desc(photos.createdAt));

    if (rows.length === 0) return [];

    const links = await db
      .select({
        photoId: albumPhotos.photoId,
        albumId: albums.id,
        albumSlug: albums.slug,
        albumTitle: albums.title,
        albumIsPrivate: albums.isPrivate,
      })
      .from(albumPhotos)
      .innerJoin(albums, eq(albumPhotos.albumId, albums.id))
      .where(
        inArray(
          albumPhotos.photoId,
          rows.map((r) => r.id)
        )
      );

    const albumMap = new Map<
      string,
      { id: string; slug: string; title: string; isPrivate: boolean }[]
    >();
    for (const l of links) {
      const list = albumMap.get(l.photoId) ?? [];
      list.push({
        id: l.albumId,
        slug: l.albumSlug,
        title: l.albumTitle,
        isPrivate: l.albumIsPrivate,
      });
      albumMap.set(l.photoId, list);
    }

    // Hide photos that belong ONLY to private album(s) from public Home & Gallery
    const publicRows = rows.filter((row) => {
      const linked = albumMap.get(row.id) ?? [];
      const hasPrivate = linked.some((a) => a.isPrivate);
      const hasPublic = linked.some((a) => !a.isPrivate);
      return !(hasPrivate && !hasPublic);
    });

    return publicRows.map((row) =>
      mapPhotoRowToPublic(
        row,
        (albumMap.get(row.id) ?? [])
          .filter((a) => !a.isPrivate)
          .map(({ id, slug, title }) => ({ id, slug, title }))
      )
    );
  } catch (err) {
    console.error("[photos] getReadyPhotos failed:", err);
    return [];
  }
}

export async function getDailyPhotos(
  dateKey: string = getDailyDateKey(),
  limit = 12
): Promise<PublicPhoto[]> {
  const ready = await getReadyPhotos();
  return dailyShuffle(ready, dateKey).slice(0, limit);
}

export async function getPhotoBySlugOrId(
  slugOrId: string,
  accessCtx?: AlbumAccessContext
): Promise<PublicPhoto | null> {
  try {
    const condition = UUID_REGEX.test(slugOrId)
      ? eq(photos.id, slugOrId)
      : eq(photos.slug, slugOrId);

    const [row] = await db.select().from(photos).where(condition).limit(1);
    if (!row || row.status !== "READY") return null;

    const links = await db
      .select({
        id: albums.id,
        slug: albums.slug,
        title: albums.title,
        isPrivate: albums.isPrivate,
      })
      .from(albumPhotos)
      .innerJoin(albums, eq(albumPhotos.albumId, albums.id))
      .where(eq(albumPhotos.photoId, row.id));

    const privateAlbums = links.filter((l) => l.isPrivate);
    const publicAlbums = links.filter((l) => !l.isPrivate);

    if (privateAlbums.length > 0 && publicAlbums.length === 0) {
      const allowed = Boolean(
        accessCtx &&
          (accessCtx.isAdmin ||
            privateAlbums.some((a) => accessCtx.unlockedAlbumIds.has(a.id)))
      );
      if (!allowed) return null;
    }

    const visibleLinks = links
      .filter(
        (l) =>
          !l.isPrivate ||
          Boolean(
            accessCtx &&
              (accessCtx.isAdmin || accessCtx.unlockedAlbumIds.has(l.id))
          )
      )
      .map(({ id, slug, title }) => ({ id, slug, title }));

    return mapPhotoRowToPublic(row, visibleLinks);
  } catch (err) {
    console.error("[photos] getPhotoBySlugOrId failed:", err);
    return null;
  }
}

export async function getAlbumsWithStats(): Promise<PublicAlbum[]> {
  try {
    const albumRows = await db
      .select()
      .from(albums)
      .where(eq(albums.isPrivate, false))
      .orderBy(asc(albums.sortOrder), desc(albums.createdAt));

    if (albumRows.length === 0) return [];

    const allLinks = await db
      .select({
        albumId: albumPhotos.albumId,
        sortOrder: albumPhotos.sortOrder,
        photo: photos,
      })
      .from(albumPhotos)
      .innerJoin(photos, eq(albumPhotos.photoId, photos.id))
      .where(eq(photos.status, "READY"))
      .orderBy(asc(albumPhotos.sortOrder), desc(photos.createdAt));

    const photosByAlbum = new Map<string, PhotoRow[]>();
    for (const item of allLinks) {
      const list = photosByAlbum.get(item.albumId) ?? [];
      list.push(item.photo);
      photosByAlbum.set(item.albumId, list);
    }

    return albumRows.map((alb) => {
      const albPhotos = photosByAlbum.get(alb.id) ?? [];
      const explicitCover = alb.coverPhotoId
        ? albPhotos.find((p) => p.id === alb.coverPhotoId)
        : undefined;
      const coverRow = explicitCover ?? albPhotos[0] ?? null;

      const paletteColors: string[] = [];
      for (const p of albPhotos) {
        if (p.dominantHex && !paletteColors.includes(p.dominantHex)) {
          paletteColors.push(p.dominantHex);
        }
        if (paletteColors.length >= 5) break;
      }
      if (paletteColors.length === 0 && coverRow?.palette) {
        for (const sw of coverRow.palette.slice(0, 5)) {
          paletteColors.push(sw.hex);
        }
      }

      const latestDate = albPhotos[0]?.createdAt ?? alb.createdAt;
      return {
        id: alb.id,
        slug: alb.slug,
        title: alb.title,
        description: alb.description,
        slideshowIntervalSec: alb.slideshowIntervalSec,
        sortOrder: alb.sortOrder,
        isPrivate: alb.isPrivate,
        hasPassword: Boolean(alb.accessPassword),
        photoCount: albPhotos.length,
        year: String(latestDate.getFullYear()),
        coverPhoto: coverRow ? mapPhotoRowToPublic(coverRow) : null,
        palette:
          paletteColors.length > 0
            ? paletteColors
            : ["#121214", "#1A1A1E", "#27272C", "#57534E", "#C8A26A"],
      };
    });
  } catch (err) {
    console.error("[photos] getAlbumsWithStats failed:", err);
    return [];
  }
}

export async function getAlbumBySlug(slug: string): Promise<{
  album: PublicAlbum;
  photos: PublicPhoto[];
  accessMeta: AlbumAccessMeta;
} | null> {
  try {
    const [alb] = await db
      .select()
      .from(albums)
      .where(eq(albums.slug, slug))
      .limit(1);
    if (!alb) return null;

    const linked = await db
      .select({ photo: photos })
      .from(albumPhotos)
      .innerJoin(photos, eq(albumPhotos.photoId, photos.id))
      .where(eq(albumPhotos.albumId, alb.id))
      .orderBy(asc(albumPhotos.sortOrder), desc(photos.createdAt));

    const readyRows = linked
      .map((l) => l.photo)
      .filter((p) => p.status === "READY");

    const mappedPhotos = readyRows.map((row) =>
      mapPhotoRowToPublic(row, [{ id: alb.id, slug: alb.slug, title: alb.title }])
    );

    const cover =
      mappedPhotos.find((p) => p.id === alb.coverPhotoId) ??
      mappedPhotos[0] ??
      null;

    const palette = mappedPhotos
      .map((p) => p.dominantHex)
      .filter((v, idx, arr) => arr.indexOf(v) === idx)
      .slice(0, 5);

    return {
      album: {
        id: alb.id,
        slug: alb.slug,
        title: alb.title,
        description: alb.description,
        slideshowIntervalSec: alb.slideshowIntervalSec,
        sortOrder: alb.sortOrder,
        isPrivate: alb.isPrivate,
        hasPassword: Boolean(alb.accessPassword),
        photoCount: mappedPhotos.length,
        year: String(alb.createdAt.getFullYear()),
        coverPhoto: cover,
        palette:
          palette.length > 0
            ? palette
            : ["#121214", "#1A1A1E", "#27272C", "#57534E", "#C8A26A"],
      },
      photos: mappedPhotos,
      accessMeta: {
        id: alb.id,
        isPrivate: alb.isPrivate,
        hasPassword: Boolean(alb.accessPassword),
        shareToken: alb.shareToken ?? null,
      },
    };
  } catch (err) {
    console.error("[photos] getAlbumBySlug failed:", err);
    return null;
  }
}
