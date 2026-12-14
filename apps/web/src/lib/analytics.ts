import { z } from "zod";
import { analyticsEvents, db } from "@portfolio/db";
import { isAdminRequest, sha256Hex } from "@/lib/auth";

export const AnalyticsEventTypeSchema = z.enum([
  "page_view",
  "photo_view",
  "photo_fullscreen",
  "photo_download",
  "album_view",
  "album_slideshow",
  "album_download",
  "search",
  "filter",
]);

export type AnalyticsEventType = z.infer<typeof AnalyticsEventTypeSchema>;

export const TrackPayloadSchema = z.object({
  eventType: AnalyticsEventTypeSchema,
  path: z.string().min(1).max(300),
  photoId: z.string().uuid().optional(),
  albumId: z.string().uuid().optional(),
  label: z.string().max(160).optional(),
  referrer: z.string().max(500).optional(),
  utmSource: z.string().max(80).optional(),
});

export type TrackPayload = z.infer<typeof TrackPayloadSchema>;

const BOT_UA_REGEX =
  /bot|crawler|spider|slurp|bytespider|amazonbot|meta-externalagent|facebookexternalhit|facebot|twitterbot|slackbot|telegrambot|discordbot|linkedinbot|pinterestbot|applebot|bingpreview|claudebot|gptbot|oai-searchbot|chatgpt-user|perplexitybot|petalbot|ccbot|semrushbot|ahrefsbot|mj12bot|yandexbot|dataforseobot|scrapy|headless|playwright|puppeteer|phantomjs|selenium|lighthouse|pagespeed|curl\/|wget\/|python|go-http-client|java\/|okhttp|axios|node-fetch|undici/i;

export function isLikelyBotUserAgent(ua: string): boolean {
  if (!ua) return true;
  if (BOT_UA_REGEX.test(ua)) return true;
  // WhatsApp link-preview scraper sends "WhatsApp/2.x" without Mozilla browser token
  if (/whatsapp/i.test(ua) && !/mozilla/i.test(ua)) return true;
  return false;
}

export function isLikelyBotRequest(req: Request): boolean {
  const ua = req.headers.get("user-agent") ?? "";
  if (isLikelyBotUserAgent(ua)) return true;
  // Real interactive browsers always send Accept-Language
  if (!req.headers.get("accept-language")) return true;
  return false;
}

/**
 * Verifies the request originated from our own web app in a real browser
 * (blocks direct scraper hits, cross-origin scripts, and curl).
 */
export function isSameOriginBrowserRequest(req: Request): boolean {
  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin") {
    return false;
  }

  const url = new URL(req.url);
  const ownHost = (
    req.headers.get("x-forwarded-host") ??
    req.headers.get("host") ??
    url.host
  )
    .toLowerCase()
    .replace(/^www\./, "");

  const originOrReferer =
    req.headers.get("origin") ?? req.headers.get("referer");
  if (!originOrReferer) return false;

  try {
    const parsedHost = new URL(originOrReferer).host
      .toLowerCase()
      .replace(/^www\./, "");
    return parsedHost === ownHost;
  } catch {
    return false;
  }
}

function detectDevice(ua: string): "mobile" | "tablet" | "desktop" {
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) {
    return "tablet";
  }
  if (
    /mobi|iphone|ipod|android|blackberry|iemobile|opera mini|windows phone/i.test(
      ua
    )
  ) {
    return "mobile";
  }
  return "desktop";
}

function safeDecodeHeader(val: string | null): string | null {
  if (!val) return null;
  try {
    const decoded = decodeURIComponent(val).trim();
    return decoded || null;
  } catch {
    return val.trim() || null;
  }
}

function normalizeSourceName(raw: string): string | null {
  const s = raw.toLowerCase().trim();
  if (!s) return null;
  if (s.includes("whatsapp") || s === "wpp" || s === "wa" || s === "wa.me") {
    return "WhatsApp";
  }
  if (s.includes("instagram") || s === "ig") return "Instagram";
  if (s.includes("facebook") || s === "fb") return "Facebook";
  if (s.includes("google")) return "Google";
  if (s === "t.co" || s.includes("twitter") || s === "x.com" || s === "x") {
    return "X / Twitter";
  }
  if (s.includes("telegram") || s === "t.me") return "Telegram";
  if (s.includes("linkedin")) return "LinkedIn";
  if (s.includes("pinterest")) return "Pinterest";
  if (s.includes("reddit")) return "Reddit";
  if (s.includes("bing.com")) return "Bing";
  if (s.includes("duckduckgo")) return "DuckDuckGo";
  if (s.includes("youtube") || s === "youtu.be") return "YouTube";
  return null;
}

function normalizeReferrer(
  rawReferrer: string | undefined | null,
  utmSource: string | undefined | null,
  ua: string,
  ownHost: string
): string {
  if (utmSource) {
    const knownUtm = normalizeSourceName(utmSource);
    if (knownUtm) return knownUtm;
    return utmSource.trim().slice(0, 60);
  }

  if (rawReferrer) {
    try {
      const refUrl = new URL(rawReferrer);
      const host = refUrl.hostname.replace(/^www\./i, "").toLowerCase();
      if (host && host !== ownHost.replace(/^www\./i, "").toLowerCase()) {
        const known = normalizeSourceName(host);
        return known ?? host.slice(0, 80);
      }
    } catch {
      // Ignore malformed referrer
    }
  }

  // Fallback for in-app browsers that strip document.referrer
  if (/instagram/i.test(ua)) return "Instagram";
  if (/fban|fbav/i.test(ua)) return "Facebook";
  if (/whatsapp/i.test(ua)) return "WhatsApp";

  return "Direto";
}

function sanitizePath(rawPath: string): string {
  const clean = rawPath.split("?")[0]?.split("#")[0]?.trim() || "/";
  return clean.startsWith("/") ? clean.slice(0, 240) : `/${clean.slice(0, 239)}`;
}

/**
 * Records a privacy-first analytics event into PostgreSQL.
 * Automatically ignores bots, /admin routes, and logged-in admin sessions.
 * Never stores raw IP addresses (only a daily rotating SHA-256 visitor hash).
 */
export async function recordAnalyticsEvent(
  req: Request,
  payload: TrackPayload
): Promise<boolean> {
  try {
    const path = sanitizePath(payload.path);
    if (path.startsWith("/admin")) return false;

    const ua = req.headers.get("user-agent") ?? "";
    if (isLikelyBotRequest(req)) return false;

    if (await isAdminRequest(req)) return false;

    const url = new URL(req.url);
    const ownHost =
      req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;

    const referrer = normalizeReferrer(
      payload.referrer ?? req.headers.get("referer"),
      payload.utmSource,
      ua,
      ownHost
    );

    const country = safeDecodeHeader(req.headers.get("x-vercel-ip-country"));
    const region = safeDecodeHeader(
      req.headers.get("x-vercel-ip-country-region")
    );
    const city = safeDecodeHeader(req.headers.get("x-vercel-ip-city"));
    const device = detectDevice(ua);

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      req.headers.get("x-real-ip") ??
      "unknown";
    const dayKey = new Date().toISOString().slice(0, 10);
    const salt = process.env.ADMIN_SESSION_SECRET ?? "portfolio-analytics";
    const visitorHash = (
      await sha256Hex(`${dayKey}|${ip}|${ua.slice(0, 80)}|${salt}`)
    ).slice(0, 16);

    await db.insert(analyticsEvents).values({
      eventType: payload.eventType,
      path,
      photoId: payload.photoId ?? null,
      albumId: payload.albumId ?? null,
      label: payload.label?.trim().slice(0, 160) || null,
      referrer,
      country,
      region,
      city,
      device,
      visitorHash,
    });

    return true;
  } catch (err) {
    console.warn("[analytics] Failed recording event:", err);
    return false;
  }
}
