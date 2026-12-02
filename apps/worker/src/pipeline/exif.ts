import exifr from "exifr";
import type { ExifData } from "@portfolio/shared";

function formatShutter(exposureTime?: number): string | null {
  if (!exposureTime || exposureTime <= 0) return null;
  if (exposureTime >= 1) return `${exposureTime.toFixed(1).replace(/\.0$/, "")}s`;
  const denom = Math.round(1 / exposureTime);
  return `1/${denom}s`;
}

/**
 * Extracts camera EXIF metadata without exposing GPS coordinates.
 */
export async function extractExif(buffer: Buffer): Promise<ExifData> {
  try {
    const raw = await exifr.parse(buffer, {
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
      typeof raw.FNumber === "number" ? `f/${Number(raw.FNumber.toFixed(1))}` : null;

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
