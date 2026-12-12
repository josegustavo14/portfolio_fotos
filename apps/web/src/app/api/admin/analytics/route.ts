import { NextResponse } from "next/server";
import { desc, gte, inArray } from "drizzle-orm";
import {
  albumPhotos,
  albums,
  analyticsEvents,
  db,
  getPublicAssetUrl,
  photos,
} from "@portfolio/db";
import { isAdminRequest } from "@/lib/auth";

type RangeKey = "7d" | "30d" | "90d" | "all";

function parseRange(raw: string | null): RangeKey {
  if (raw === "7d" || raw === "30d" || raw === "90d" || raw === "all") {
    return raw;
  }
  return "30d";
}

function getSinceDate(range: RangeKey): Date | null {
  if (range === "all") return null;
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function incMap(map: Map<string, number>, key: string, by = 1) {
  map.set(key, (map.get(key) ?? 0) + by);
}

function formatLocation(
  city: string | null,
  region: string | null,
  country: string | null
): string | null {
  const parts = [city, region, country].filter((p): p is string => Boolean(p));
  if (parts.length === 0) return null;
  return parts.join(", ");
}

export async function GET(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const range = parseRange(searchParams.get("range"));
    const since = getSinceDate(range);

    const events = since
      ? await db
          .select()
          .from(analyticsEvents)
          .where(gte(analyticsEvents.createdAt, since))
          .orderBy(desc(analyticsEvents.createdAt))
          .limit(25000)
      : await db
          .select()
          .from(analyticsEvents)
          .orderBy(desc(analyticsEvents.createdAt))
          .limit(25000);

    const uniqueVisitors = new Set<string>();
    let pageViews = 0;
    let photoViews = 0;
    let photoFullscreens = 0;
    let albumViews = 0;
    let albumSlideshows = 0;
    let downloads = 0;
    const downloadsByVariant = {
      original: 0,
      "4k": 0,
      web: 0,
      albumZip: 0,
    };

    const dailyMap = new Map<
      string,
      { date: string; pageViews: number; photoViews: number; downloads: number }
    >();

    // Seed continuous days for 7d / 30d charts
    if (range === "7d" || range === "30d") {
      const daysCount = range === "7d" ? 7 : 30;
      for (let i = daysCount - 1; i >= 0; i--) {
        const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
        const key = d.toISOString().slice(0, 10);
        dailyMap.set(key, {
          date: key,
          pageViews: 0,
          photoViews: 0,
          downloads: 0,
        });
      }
    }

    const photoStats = new Map<
      string,
      { views: number; fullscreens: number; downloads: number; fallbackTitle: string }
    >();
    const albumStats = new Map<
      string,
      { views: number; slideshows: number; downloads: number; fallbackTitle: string }
    >();
    const pathCounts = new Map<string, number>();
    const referrerCounts = new Map<string, number>();
    const locationCounts = new Map<string, { label: string; country: string | null; count: number }>();
    const devices = { mobile: 0, desktop: 0, tablet: 0 };
    const searchCounts = new Map<string, number>();
    const filterCounts = new Map<string, number>();

    for (const ev of events) {
      if (ev.visitorHash) uniqueVisitors.add(ev.visitorHash);

      const dayKey = ev.createdAt.toISOString().slice(0, 10);
      let dayBucket = dailyMap.get(dayKey);
      if (!dayBucket) {
        dayBucket = { date: dayKey, pageViews: 0, photoViews: 0, downloads: 0 };
        dailyMap.set(dayKey, dayBucket);
      }

      if (ev.eventType === "page_view") {
        pageViews++;
        dayBucket.pageViews++;
        incMap(pathCounts, ev.path);
        incMap(referrerCounts, ev.referrer || "Direto");

        const locLabel = formatLocation(ev.city, ev.region, ev.country);
        if (locLabel) {
          const existingLoc = locationCounts.get(locLabel);
          if (existingLoc) existingLoc.count++;
          else
            locationCounts.set(locLabel, {
              label: locLabel,
              country: ev.country,
              count: 1,
            });
        }

        if (ev.device === "mobile") devices.mobile++;
        else if (ev.device === "tablet") devices.tablet++;
        else devices.desktop++;
      } else if (ev.eventType === "photo_view") {
        photoViews++;
        dayBucket.photoViews++;
        if (ev.photoId) {
          const cur = photoStats.get(ev.photoId) ?? {
            views: 0,
            fullscreens: 0,
            downloads: 0,
            fallbackTitle: ev.label ?? "Fotografia",
          };
          cur.views++;
          photoStats.set(ev.photoId, cur);
        }
      } else if (ev.eventType === "photo_fullscreen") {
        photoFullscreens++;
        if (ev.photoId) {
          const cur = photoStats.get(ev.photoId) ?? {
            views: 0,
            fullscreens: 0,
            downloads: 0,
            fallbackTitle: ev.label ?? "Fotografia",
          };
          cur.fullscreens++;
          photoStats.set(ev.photoId, cur);
        }
      } else if (ev.eventType === "photo_download") {
        downloads++;
        dayBucket.downloads++;
        if (ev.label === "4k") downloadsByVariant["4k"]++;
        else if (ev.label === "web") downloadsByVariant.web++;
        else downloadsByVariant.original++;

        if (ev.photoId) {
          const cur = photoStats.get(ev.photoId) ?? {
            views: 0,
            fullscreens: 0,
            downloads: 0,
            fallbackTitle: "Fotografia",
          };
          cur.downloads++;
          photoStats.set(ev.photoId, cur);
        }
      } else if (ev.eventType === "album_view") {
        albumViews++;
        if (ev.albumId) {
          const cur = albumStats.get(ev.albumId) ?? {
            views: 0,
            slideshows: 0,
            downloads: 0,
            fallbackTitle: ev.label ?? "Álbum",
          };
          cur.views++;
          albumStats.set(ev.albumId, cur);
        }
      } else if (ev.eventType === "album_slideshow") {
        albumSlideshows++;
        if (ev.albumId) {
          const cur = albumStats.get(ev.albumId) ?? {
            views: 0,
            slideshows: 0,
            downloads: 0,
            fallbackTitle: ev.label ?? "Álbum",
          };
          cur.slideshows++;
          albumStats.set(ev.albumId, cur);
        }
      } else if (ev.eventType === "album_download") {
        downloads++;
        downloadsByVariant.albumZip++;
        dayBucket.downloads++;
        if (ev.albumId) {
          const cur = albumStats.get(ev.albumId) ?? {
            views: 0,
            slideshows: 0,
            downloads: 0,
            fallbackTitle: "Álbum",
          };
          cur.downloads++;
          albumStats.set(ev.albumId, cur);
        }
      } else if (ev.eventType === "search" && ev.label) {
        incMap(searchCounts, ev.label.toLowerCase());
      } else if (ev.eventType === "filter" && ev.label) {
        incMap(filterCounts, ev.label);
      }
    }

    // Hydrate top photos & top albums with current titles, slugs and thumbnails
    const photoIds = [...photoStats.keys()];
    const albumIds = [...albumStats.keys()];

    const [photoRows, albumRows] = await Promise.all([
      photoIds.length > 0
        ? db.select().from(photos).where(inArray(photos.id, photoIds))
        : Promise.resolve([]),
      albumIds.length > 0
        ? db.select().from(albums).where(inArray(albums.id, albumIds))
        : Promise.resolve([]),
    ]);

    const photoById = new Map(photoRows.map((p) => [p.id, p]));
    const albumById = new Map(albumRows.map((a) => [a.id, a]));

    // Fetch album cover previews
    const coverPhotoIds = albumRows
      .map((a) => a.coverPhotoId)
      .filter((id): id is string => Boolean(id));
    const missingCoverAlbumIds = albumRows
      .filter((a) => !a.coverPhotoId)
      .map((a) => a.id);

    const [explicitCovers, fallbackLinks] = await Promise.all([
      coverPhotoIds.length > 0
        ? db.select().from(photos).where(inArray(photos.id, coverPhotoIds))
        : Promise.resolve([]),
      missingCoverAlbumIds.length > 0
        ? db
            .select({
              albumId: albumPhotos.albumId,
              photoId: albumPhotos.photoId,
            })
            .from(albumPhotos)
            .where(inArray(albumPhotos.albumId, missingCoverAlbumIds))
        : Promise.resolve([]),
    ]);

    const fallbackPhotoIds = [...new Set(fallbackLinks.map((l) => l.photoId))];
    const fallbackPhotos =
      fallbackPhotoIds.length > 0
        ? await db
            .select()
            .from(photos)
            .where(inArray(photos.id, fallbackPhotoIds))
        : [];

    const coverLookup = new Map([
      ...photoRows.map((p) => [p.id, p] as const),
      ...explicitCovers.map((p) => [p.id, p] as const),
      ...fallbackPhotos.map((p) => [p.id, p] as const),
    ]);

    const getThumbUrl = (p: (typeof photoRows)[number] | undefined): string | null => {
      if (!p?.r2Variants) return null;
      const key =
        p.r2Variants.webp640 ??
        p.r2Variants.avif640 ??
        p.r2Variants.webp960 ??
        p.r2Variants.webp1280;
      return key ? getPublicAssetUrl(key) : null;
    };

    const topPhotos = [...photoStats.entries()]
      .map(([id, st]) => {
        const row = photoById.get(id);
        return {
          id,
          slug: row?.slug ?? null,
          title: row?.title ?? st.fallbackTitle,
          previewUrl: getThumbUrl(row),
          dominantHex: row?.dominantHex ?? "#1A1A1E",
          views: st.views,
          fullscreens: st.fullscreens,
          downloads: st.downloads,
          score: st.views + st.fullscreens * 2 + st.downloads * 3,
        };
      })
      .sort((a, b) => b.views - a.views || b.score - a.score)
      .slice(0, 12);

    const topAlbums = [...albumStats.entries()]
      .map(([id, st]) => {
        const alb = albumById.get(id);
        const fallbackPhotoId = fallbackLinks.find(
          (l) => l.albumId === id
        )?.photoId;
        const coverRow = alb?.coverPhotoId
          ? coverLookup.get(alb.coverPhotoId)
          : fallbackPhotoId
            ? coverLookup.get(fallbackPhotoId)
            : undefined;
        return {
          id,
          slug: alb?.slug ?? null,
          title: alb?.title ?? st.fallbackTitle,
          coverUrl: getThumbUrl(coverRow),
          views: st.views,
          slideshows: st.slideshows,
          downloads: st.downloads,
        };
      })
      .sort((a, b) => b.views - a.views || b.downloads - a.downloads)
      .slice(0, 10);

    const topPaths = [...pathCounts.entries()]
      .map(([path, views]) => ({ path, views }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 12);

    const referrers = [...referrerCounts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const locations = [...locationCounts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    const searches = [...searchCounts.entries()]
      .map(([term, count]) => ({ term, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const filters = [...filterCounts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const daily = [...dailyMap.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-30);

    const recent = events.slice(0, 25).map((ev) => ({
      id: ev.id,
      eventType: ev.eventType,
      path: ev.path,
      label: ev.label,
      referrer: ev.referrer,
      location: formatLocation(ev.city, ev.region, ev.country),
      device: ev.device,
      createdAt: ev.createdAt.toISOString(),
    }));

    return NextResponse.json({
      range,
      summary: {
        pageViews,
        uniqueVisitors: uniqueVisitors.size,
        photoViews,
        photoFullscreens,
        albumViews,
        albumSlideshows,
        downloads,
        downloadsByVariant,
      },
      daily,
      topPhotos,
      topAlbums,
      topPaths,
      referrers,
      locations,
      devices,
      searches,
      filters,
      recent,
    });
  } catch (err) {
    console.error("[admin/analytics] GET failed:", err);
    return NextResponse.json(
      { error: "Failed to load analytics" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await db.delete(analyticsEvents);
  return NextResponse.json({ ok: true });
}
