import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import {
  and,
  asc,
  cosineDistance,
  desc,
  eq,
  gte,
  isNotNull,
  lt,
  sql,
  type SQL,
} from "drizzle-orm";
import { db, photos } from "@portfolio/db";
import { LUMINANCE_THRESHOLDS } from "@portfolio/shared";
import { mapPhotoRowToPublic } from "@/lib/photos";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const query = (searchParams.get("q") ?? "").trim();
  const mode = searchParams.get("mode") ?? "all";

  if (query.length < 2) {
    return NextResponse.json({ mode: "lexical", photos: [] });
  }

  const baseConditions: SQL[] = [
    eq(photos.status, "READY"),
    // Exclude photos that belong exclusively to private album(s)
    sql`NOT (
      EXISTS (
        SELECT 1 FROM album_photos ap
        JOIN albums a ON a.id = ap.album_id
        WHERE ap.photo_id = ${photos.id} AND a.is_private = true
      )
      AND NOT EXISTS (
        SELECT 1 FROM album_photos ap
        JOIN albums a ON a.id = ap.album_id
        WHERE ap.photo_id = ${photos.id} AND a.is_private = false
      )
    )`,
  ];
  if (mode === "dark") {
    baseConditions.push(lt(photos.luminance, LUMINANCE_THRESHOLDS.lightMin));
  } else if (mode === "light") {
    baseConditions.push(gte(photos.luminance, LUMINANCE_THRESHOLDS.lightMin));
  }

  // 1. Semantic search with Gemini text-embedding-004 + pgvector cosineDistance
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const embRes = await ai.models.embedContent({
        model: "text-embedding-004",
        contents: query,
      });
      const vector = embRes.embeddings?.[0]?.values;

      if (vector && vector.length === 768) {
        const distance = cosineDistance(photos.embedding, vector);
        const semanticRows = await db
          .select({ photo: photos, distance })
          .from(photos)
          .where(and(...baseConditions, isNotNull(photos.embedding)))
          .orderBy(asc(distance))
          .limit(24);

        const matched = semanticRows
          .filter((r) => Number(r.distance) < 0.65)
          .map((r) => mapPhotoRowToPublic(r.photo));

        if (matched.length > 0) {
          return NextResponse.json({ mode: "semantic", photos: matched });
        }
      }
    } catch (err) {
      console.warn(
        "[search] Semantic embedding failed, falling back to lexical:",
        err
      );
    }
  }

  // 2. Lexical fallback (title, AI caption, AI tags, EXIF camera/lens)
  try {
    const pattern = `%${query}%`;
    const lexicalRows = await db
      .select()
      .from(photos)
      .where(
        and(
          ...baseConditions,
          sql`(
            ${photos.title} ILIKE ${pattern}
            OR COALESCE(${photos.aiCaption}, '') ILIKE ${pattern}
            OR COALESCE(array_to_string(${photos.aiTags}, ' '), '') ILIKE ${pattern}
            OR COALESCE(${photos.exif}::text, '') ILIKE ${pattern}
          )`
        )
      )
      .orderBy(desc(photos.createdAt))
      .limit(36);

    return NextResponse.json({
      mode: "lexical",
      photos: lexicalRows.map((row) => mapPhotoRowToPublic(row)),
    });
  } catch (err) {
    console.error("[search] Lexical search failed:", err);
    return NextResponse.json(
      { error: "Search failed", mode: "lexical", photos: [] },
      { status: 500 }
    );
  }
}
