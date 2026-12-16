import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  real,
  jsonb,
  timestamp,
  index,
  primaryKey,
  vector,
} from "drizzle-orm/pg-core";
import type {
  ColorSwatch,
  ExifData,
  HistogramData,
  PhotoStatus,
} from "@portfolio/shared";

export const photos = pgTable(
  "photos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    originalFilename: text("original_filename"),
    status: text("status").$type<PhotoStatus>().notNull().default("UPLOADING"),

    width: integer("width"),
    height: integer("height"),
    fileSizeBytes: integer("file_size_bytes"),
    contentHash: text("content_hash").unique(),
    perceptualHash: text("perceptual_hash"),
    thumbhash: text("thumbhash"),

    // Camera metadata (GPS intentionally stripped from public download file)
    exif: jsonb("exif").$type<ExifData>(),

    // Color & Luminance analysis (OKLCH)
    luminance: real("luminance"),
    dominantHue: real("dominant_hue"),
    dominantHex: text("dominant_hex"),
    palette: jsonb("palette").$type<ColorSwatch[]>(),
    histogram: jsonb("histogram").$type<HistogramData>(),

    // Semantic AI (Gemini API + pgvector)
    aiCaption: text("ai_caption"),
    aiTags: text("ai_tags").array(),
    embedding: vector("embedding", { dimensions: 768 }),

    // Cloudflare R2 / S3 keys
    r2StagingKey: text("r2_staging_key"),
    r2OriginalKey: text("r2_original_key"),
    r2DownloadFullKey: text("r2_download_full_key"),
    r2Download4kKey: text("r2_download_4k_key"),
    r2DownloadWebKey: text("r2_download_web_key"),
    r2Variants: jsonb("r2_variants").$type<{
      avif640?: string;
      avif1280?: string;
      avif2400?: string;
      webp640?: string;
      webp960?: string;
      webp1280?: string;
      webp2400?: string;
    }>(),

    downloadCount: integer("download_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("photos_status_idx").on(table.status),
    index("photos_luminance_idx").on(table.luminance),
    index("photos_dominant_hue_idx").on(table.dominantHue),
    index("photos_embedding_hnsw_idx").using(
      "hnsw",
      table.embedding.op("vector_cosine_ops")
    ),
  ]
);

export const albums = pgTable("albums", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description"),
  coverPhotoId: uuid("cover_photo_id").references(() => photos.id, {
    onDelete: "set null",
  }),
  slideshowIntervalSec: integer("slideshow_interval_sec").notNull().default(5),
  sortOrder: integer("sort_order").notNull().default(0),
  isPrivate: boolean("is_private").notNull().default(false),
  accessPassword: text("access_password"),
  shareToken: text("share_token").unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const albumPhotos = pgTable(
  "album_photos",
  {
    albumId: uuid("album_id")
      .notNull()
      .references(() => albums.id, { onDelete: "cascade" }),
    photoId: uuid("photo_id")
      .notNull()
      .references(() => photos.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.albumId, table.photoId] })]
);

export const adminConfig = pgTable("admin_config", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const analyticsEvents = pgTable(
  "analytics_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventType: text("event_type").notNull(),
    path: text("path").notNull(),
    photoId: uuid("photo_id").references(() => photos.id, {
      onDelete: "set null",
    }),
    albumId: uuid("album_id").references(() => albums.id, {
      onDelete: "set null",
    }),
    label: text("label"),
    referrer: text("referrer"),
    country: text("country"),
    region: text("region"),
    city: text("city"),
    device: text("device"),
    visitorHash: text("visitor_hash"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("analytics_events_created_at_idx").on(table.createdAt),
    index("analytics_events_type_created_idx").on(
      table.eventType,
      table.createdAt
    ),
    index("analytics_events_photo_idx").on(table.photoId),
    index("analytics_events_album_idx").on(table.albumId),
  ]
);

export type PhotoRow = typeof photos.$inferSelect;
export type NewPhotoRow = typeof photos.$inferInsert;
export type AlbumRow = typeof albums.$inferSelect;
export type AnalyticsEventRow = typeof analyticsEvents.$inferSelect;
