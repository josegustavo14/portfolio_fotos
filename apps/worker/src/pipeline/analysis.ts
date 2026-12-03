import crypto from "node:crypto";
import sharp from "sharp";
import {
  computeDHashFromGray9x8,
  rgbToHex,
  rgbToOklch,
  type ColorSwatch,
  type HistogramData,
} from "@portfolio/shared";

export interface VisualAnalysisResult {
  contentHash: string;
  perceptualHash: string;
  luminance: number;
  dominantHue: number;
  dominantHex: string;
  palette: ColorSwatch[];
  histogram: HistogramData;
}

/**
 * Downsamples the photo into raw RGB pixels and computes:
 * - SHA-256 content hash + 64-bit dHash perceptual hash
 * - 64-bin normalized RGB + Luminance histogram
 * - Mean perceptual OKLCH luminance (L in [0, 1]) for Dark/Light gallery curation
 * - Quantized 5-color dominant palette + dominant OKLCH Hue for the Color Grid
 */
export async function analyzeImageVisuals(
  buffer: Buffer
): Promise<VisualAnalysisResult> {
  const contentHash = crypto.createHash("sha256").update(buffer).digest("hex");

  const [{ data, info }, dHashRaw] = await Promise.all([
    sharp(buffer)
      .rotate()
      .resize(256, 256, { fit: "inside" })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true }),
    sharp(buffer)
      .rotate()
      .greyscale()
      .resize(9, 8, { fit: "fill" })
      .raw()
      .toBuffer(),
  ]);

  const perceptualHash = computeDHashFromGray9x8(dHashRaw);

  const pixelCount = info.width * info.height;
  const bins = 64;
  const rHist = new Array<number>(bins).fill(0);
  const gHist = new Array<number>(bins).fill(0);
  const bHist = new Array<number>(bins).fill(0);
  const lHist = new Array<number>(bins).fill(0);

  let totalL = 0;

  // Coarse 3D RGB bucket quantization (4 bits/channel -> 4096 buckets)
  const buckets = new Map<number, { count: number; r: number; g: number; b: number }>();

  for (let i = 0; i < data.length; i += 3) {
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

  const maxBin = Math.max(
    1,
    ...rHist,
    ...gHist,
    ...bHist,
    ...lHist
  );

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

  const primarySwatch = palette[0] ?? {
    hex: "#121214",
    ratio: 1,
    l: 0.2,
    c: 0,
    h: 0,
  };

  return {
    contentHash,
    perceptualHash,
    luminance: Number((totalL / Math.max(1, pixelCount)).toFixed(4)),
    dominantHue: primarySwatch.h,
    dominantHex: primarySwatch.hex,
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
