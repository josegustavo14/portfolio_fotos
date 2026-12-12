import { NextResponse } from "next/server";
import { inArray, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { db, photos } from "@portfolio/db";
import {
  dHashHammingDistance,
  PERCEPTUAL_DUPLICATE_MAX_DISTANCE,
} from "@portfolio/shared";
import { isAdminOrCameraSyncRequest } from "@/lib/camera-sync-auth";

const CheckItemSchema = z.object({
  localId: z.string().min(1),
  filename: z.string().min(1),
  contentHash: z.string().length(64),
  perceptualHash: z.string().length(16).optional(),
});

const CheckRequestSchema = z.object({
  items: z.array(CheckItemSchema).min(1).max(200),
});

export async function POST(req: Request) {
  if (!(await isAdminOrCameraSyncRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { items } = CheckRequestSchema.parse(await req.json());

    const existingRows = await db
      .select({
        id: photos.id,
        slug: photos.slug,
        title: photos.title,
        status: photos.status,
        contentHash: photos.contentHash,
        perceptualHash: photos.perceptualHash,
      })
      .from(photos)
      .where(inArray(photos.status, ["READY", "ARCHIVED", "TRASHED"]));

    const byContentHash = new Map<
      string,
      { id: string; slug: string; title: string; status: string }
    >();
    const withPerceptual: {
      id: string;
      slug: string;
      title: string;
      status: string;
      perceptualHash: string;
    }[] = [];

    for (const row of existingRows) {
      if (row.contentHash) {
        byContentHash.set(row.contentHash, {
          id: row.id,
          slug: row.slug,
          title: row.title,
          status: row.status,
        });
      }
      if (row.perceptualHash) {
        withPerceptual.push({
          id: row.id,
          slug: row.slug,
          title: row.title,
          status: row.status,
          perceptualHash: row.perceptualHash,
        });
      }
    }

    // Also include non-READY rows that already hold a contentHash (e.g., active upload)
    const pendingRows = await db
      .select({
        id: photos.id,
        slug: photos.slug,
        title: photos.title,
        status: photos.status,
        contentHash: photos.contentHash,
      })
      .from(photos)
      .where(isNotNull(photos.contentHash));

    for (const row of pendingRows) {
      if (row.contentHash && !byContentHash.has(row.contentHash)) {
        byContentHash.set(row.contentHash, {
          id: row.id,
          slug: row.slug,
          title: row.title,
          status: row.status,
        });
      }
    }

    const results = items.map((item) => {
      const exact = byContentHash.get(item.contentHash);
      if (exact) {
        return {
          localId: item.localId,
          status: "exact_duplicate" as const,
          match: exact,
        };
      }

      if (item.perceptualHash) {
        let closest: {
          id: string;
          slug: string;
          title: string;
          status: string;
          distance: number;
        } | null = null;

        for (const candidate of withPerceptual) {
          const dist = dHashHammingDistance(
            item.perceptualHash,
            candidate.perceptualHash
          );
          if (
            dist <= PERCEPTUAL_DUPLICATE_MAX_DISTANCE &&
            (!closest || dist < closest.distance)
          ) {
            closest = {
              id: candidate.id,
              slug: candidate.slug,
              title: candidate.title,
              status: candidate.status,
              distance: dist,
            };
          }
        }

        if (closest) {
          return {
            localId: item.localId,
            status: "visual_duplicate" as const,
            match: closest,
          };
        }
      }

      return {
        localId: item.localId,
        status: "unique" as const,
        match: null,
      };
    });

    return NextResponse.json({ results });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
