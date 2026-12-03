"use client";

import exifr from "exifr";
import { rgbaToThumbHash } from "thumbhash";
import {
  computeDHashFromGray9x8,
  rgbToHex,
  rgbToOklch,
  type ColorSwatch,
  type ExifData,
  type HistogramData,
} from "@portfolio/shared";

export interface BrowserProcessedPhoto {
  width: number;
  height: number;
  fileSizeBytes: number;
  contentHash: string;
  perceptualHash: string;
  thumbhash: string;
  exif: ExifData;
  luminance: number;
  dominantHue: number;
  dominantHex: string;
  palette: ColorSwatch[];
  histogram: HistogramData;
  blobs: {
    original: Blob;
    download4k: Blob;
    downloadWeb: Blob;
    webp2400: Blob;
    webp1280: Blob;
    webp960: Blob;
    webp640: Blob;
  };
}

/**
 * Computes SHA-256 hex digest of the raw File bytes in ~15ms using Web Crypto.
 * Used before image encoding for instant exact deduplication and content-addressed R2 keys.
 */
export async function computeFileSha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function computeDHashFromBitmap(bitmap: ImageBitmap): string {
  const canvas = document.createElement("canvas");
  canvas.width = 9;
  canvas.height = 8;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "0000000000000000";
  ctx.drawImage(bitmap, 0, 0, 9, 8);
  const rgba = ctx.getImageData(0, 0, 9, 8).data;
  const gray = new Uint8Array(72);
  for (let i = 0; i < 72; i++) {
    const r = rgba[i * 4] ?? 0;
    const g = rgba[i * 4 + 1] ?? 0;
    const b = rgba[i * 4 + 2] ?? 0;
    gray[i] = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
  }
  return computeDHashFromGray9x8(gray);
}

function formatShutter(exposureTime?: number): string | null {
  if (!exposureTime || exposureTime <= 0) return null;
  if (exposureTime >= 1) {
    return `${exposureTime.toFixed(1).replace(/\.0$/, "")}s`;
  }
  return `1/${Math.round(1 / exposureTime)}s`;
}

async function extractExifInBrowser(file: File): Promise<ExifData> {
  try {
    const raw = await exifr.parse(file, {
      gps: false,
      tiff: true,
      exif: true,
      xmp: true,
      icc: false,
    });

    if (!raw) {
      return {
        camera: null,
        lens: null,
        focalLengthMm: null,
        aperture: null,
        shutterSpeed: null,
        iso: null,
        takenAt: null,
        colorSpace: null,
      };
    }

    const make = typeof raw.Make === "string" ? raw.Make.trim() : "";
    const model = typeof raw.Model === "string" ? raw.Model.trim() : "";
    const camera =
      model && make && !model.toLowerCase().startsWith(make.toLowerCase())
        ? `${make} ${model}`
        : model || make || null;

    const aperture =
      typeof raw.FNumber === "number"
        ? `f/${Number(raw.FNumber.toFixed(1))}`
        : null;

    const takenAt =
      raw.DateTimeOriginal instanceof Date
        ? raw.DateTimeOriginal.toISOString()
        : typeof raw.DateTimeOriginal === "string"
          ? raw.DateTimeOriginal
          : null;

    return {
      camera,
      lens: typeof raw.LensModel === "string" ? raw.LensModel.trim() : null,
      focalLengthMm:
        typeof raw.FocalLength === "number" ? Math.round(raw.FocalLength) : null,
      aperture,
      shutterSpeed: formatShutter(raw.ExposureTime),
      iso: typeof raw.ISO === "number" ? raw.ISO : null,
      takenAt,
      colorSpace:
        typeof raw.ColorSpace === "string"
          ? raw.ColorSpace
          : raw.ColorSpace === 1
            ? "sRGB"
            : null,
    };
  } catch {
    return {
      camera: null,
      lens: null,
      focalLengthMm: null,
      aperture: null,
      shutterSpeed: null,
      iso: null,
      takenAt: null,
      colorSpace: null,
    };
  }
}

function fitDimensions(
  srcW: number,
  srcH: number,
  maxSide: number
): { width: number; height: number } {
  const longest = Math.max(srcW, srcH);
  if (longest <= maxSide) {
    return { width: srcW, height: srcH };
  }
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(srcW * scale)),
    height: Math.max(1, Math.round(srcH * scale)),
  };
}

async function encodeBitmap(
  bitmap: ImageBitmap,
  maxSide: number | null,
  mimeType: "image/jpeg" | "image/webp",
  quality: number
): Promise<Blob> {
  const { width, height } = maxSide
    ? fitDimensions(bitmap.width, bitmap.height, maxSide)
    : { width: bitmap.width, height: bitmap.height };

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D indisponível no navegador");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Falha ao codificar ${mimeType}`));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function computeThumbHashAndAnalysis(bitmap: ImageBitmap) {
  // 1. ThumbHash (<= 100x100)
  const thDims = fitDimensions(bitmap.width, bitmap.height, 100);
  const thCanvas = document.createElement("canvas");
  thCanvas.width = thDims.width;
  thCanvas.height = thDims.height;
  const thCtx = thCanvas.getContext("2d");
  if (!thCtx) throw new Error("Canvas 2D indisponível");
  thCtx.drawImage(bitmap, 0, 0, thDims.width, thDims.height);
  const thPixels = thCtx.getImageData(0, 0, thDims.width, thDims.height).data;
  const hashBytes = rgbaToThumbHash(thDims.width, thDims.height, thPixels);
  const thumbhash = uint8ToBase64(hashBytes);

  // 2. OKLCH luminance + 64-bin RGB Histogram + 5-color palette (<= 256x256)
  const anDims = fitDimensions(bitmap.width, bitmap.height, 256);
  const anCanvas = document.createElement("canvas");
  anCanvas.width = anDims.width;
  anCanvas.height = anDims.height;
  const anCtx = anCanvas.getContext("2d");
  if (!anCtx) throw new Error("Canvas 2D indisponível");
  anCtx.drawImage(bitmap, 0, 0, anDims.width, anDims.height);
  const data = anCtx.getImageData(0, 0, anDims.width, anDims.height).data;

  const pixelCount = anDims.width * anDims.height;
  const bins = 64;
  const rHist = new Array<number>(bins).fill(0);
  const gHist = new Array<number>(bins).fill(0);
  const bHist = new Array<number>(bins).fill(0);
  const lHist = new Array<number>(bins).fill(0);

  let totalL = 0;
  const buckets = new Map<
    number,
    { count: number; r: number; g: number; b: number }
  >();

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;

    const rBin = Math.min(bins - 1, r >> 2);
    const gBin = Math.min(bins - 1, g >> 2);
    const bBin = Math.min(bins - 1, b >> 2);
    const luma8 = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
    const lBin = Math.min(bins - 1, luma8 >> 2);

    rHist[rBin] = (rHist[rBin] ?? 0) + 1;
    gHist[gBin] = (gHist[gBin] ?? 0) + 1;
    bHist[bBin] = (bHist[bBin] ?? 0) + 1;
    lHist[lBin] = (lHist[lBin] ?? 0) + 1;

    totalL += rgbToOklch(r, g, b).l;

    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const existing = buckets.get(key);
    if (existing) {
      existing.count++;
      existing.r += r;
      existing.g += g;
      existing.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
  }

  const maxBin = Math.max(1, ...rHist, ...gHist, ...bHist, ...lHist);
  const normalize = (arr: number[]) =>
    arr.map((v) => Number((v / maxBin).toFixed(4)));

  const sortedBuckets = [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const palette: ColorSwatch[] = sortedBuckets.map((bk) => {
    const avgR = bk.r / bk.count;
    const avgG = bk.g / bk.count;
    const avgB = bk.b / bk.count;
    const oklch = rgbToOklch(avgR, avgG, avgB);
    return {
      hex: rgbToHex(avgR, avgG, avgB),
      ratio: Number((bk.count / pixelCount).toFixed(4)),
      l: oklch.l,
      c: oklch.c,
      h: oklch.h,
    };
  });

  const primary = palette[0] ?? {
    hex: "#121214",
    ratio: 1,
    l: 0.2,
    c: 0,
    h: 0,
  };

  return {
    thumbhash,
    luminance: Number((totalL / Math.max(1, pixelCount)).toFixed(4)),
    dominantHue: primary.h,
    dominantHex: primary.hex,
    palette,
    histogram: {
      bins,
      r: normalize(rHist),
      g: normalize(gHist),
      b: normalize(bHist),
      luma: normalize(lHist),
    },
  };
}

/**
 * Full client-side photography pipeline running directly in the browser:
 * extracts EXIF (no GPS), computes OKLCH luminance/palette + RGB histogram + ThumbHash,
 * and encodes GPS-stripped Full-Res/4K/Web JPEGs + responsive WebP display variants.
 */
export async function processPhotoInBrowser(
  file: File,
  onStage?: (stage: string, pct: number) => void,
  precomputedSha256?: string
): Promise<BrowserProcessedPhoto> {
  onStage?.("Calculando hash e lendo EXIF...", 12);
  const [contentHash, exif, bitmap] = await Promise.all([
    precomputedSha256 ? Promise.resolve(precomputedSha256) : computeFileSha256(file),
    extractExifInBrowser(file),
    createImageBitmap(file, { imageOrientation: "from-image" }),
  ]);

  try {
    onStage?.("Analisando cores, luz e histograma RGB...", 28);
    const perceptualHash = computeDHashFromBitmap(bitmap);
    const analysis = computeThumbHashAndAnalysis(bitmap);

    onStage?.("Gerando versões otimizadas e downloads em alta...", 45);
    const isJpegFile =
      file.type === "image/jpeg" || /\.jpe?g$/i.test(file.name);

    const [
      original,
      download4k,
      downloadWeb,
      webp2400,
      webp1280,
      webp960,
      webp640,
    ] = await Promise.all([
      isJpegFile
        ? Promise.resolve<Blob>(file)
        : encodeBitmap(bitmap, null, "image/jpeg", 0.98),
      encodeBitmap(bitmap, 3840, "image/jpeg", 0.92),
      encodeBitmap(bitmap, 1920, "image/jpeg", 0.88),
      encodeBitmap(bitmap, 2400, "image/webp", 0.86),
      encodeBitmap(bitmap, 1280, "image/webp", 0.83),
      encodeBitmap(bitmap, 960, "image/webp", 0.81),
      encodeBitmap(bitmap, 640, "image/webp", 0.78),
    ]);

    return {
      width: bitmap.width,
      height: bitmap.height,
      fileSizeBytes: original.size,
      contentHash,
      perceptualHash,
      exif,
      ...analysis,
      blobs: {
        original,
        download4k,
        downloadWeb,
        webp2400,
        webp1280,
        webp960,
        webp640,
      },
    };
  } finally {
    bitmap.close();
  }
}
