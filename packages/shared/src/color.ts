import { LUMINANCE_THRESHOLDS } from "./types.js";

export type TonalKey = "low-key" | "mid-key" | "high-key";

export interface OklchColor {
  /** Perceptual lightness in [0, 1] */
  l: number;
  /** Chroma (saturation) >= 0 */
  c: number;
  /** Hue angle in degrees [0, 360) */
  h: number;
}

function srgbChannelToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

/**
 * Converts 8-bit sRGB (0-255) to perceptual OKLCH.
 * Used to classify photos into Dark (Low-Key) vs Light (High-Key) modes
 * and sort the chromatic Color Grid smoothly.
 */
export function rgbToOklch(r: number, g: number, b: number): OklchColor {
  const lr = srgbChannelToLinear(r);
  const lg = srgbChannelToLinear(g);
  const lb = srgbChannelToLinear(b);

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const b_ = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  const C = Math.sqrt(a * a + b_ * b_);
  let H = (Math.atan2(b_, a) * 180) / Math.PI;
  if (H < 0) H += 360;

  return {
    l: Math.max(0, Math.min(1, Number(L.toFixed(4)))),
    c: Number(C.toFixed(4)),
    h: Number((C < 0.005 ? 0 : H).toFixed(2)),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

export function classifyTonalKey(luminance: number): TonalKey {
  if (luminance <= LUMINANCE_THRESHOLDS.darkMax) return "low-key";
  if (luminance >= LUMINANCE_THRESHOLDS.lightMin) return "high-key";
  return "mid-key";
}
