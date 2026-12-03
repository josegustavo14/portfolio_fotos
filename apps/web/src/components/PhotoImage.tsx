"use client";

import { useMemo, useState } from "react";
import { thumbHashToDataURL } from "thumbhash";
import type { PublicPhoto } from "@/lib/photos";

interface PhotoImageProps {
  photo: Pick<
    PublicPhoto,
    "title" | "width" | "height" | "thumbhash" | "dominantHex" | "urls"
  >;
  sizes?: string;
  priority?: boolean;
  className?: string;
  objectFit?: "cover" | "contain";
}

function decodeThumbHashToDataUrl(base64: string | null): string | null {
  if (!base64) return null;
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return thumbHashToDataURL(bytes);
  } catch {
    return null;
  }
}

export function PhotoImage({
  photo,
  sizes = "(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw",
  priority = false,
  className = "",
  objectFit = "cover",
}: PhotoImageProps) {
  const [loaded, setLoaded] = useState(false);

  const placeholderUrl = useMemo(
    () => decodeThumbHashToDataUrl(photo.thumbhash),
    [photo.thumbhash]
  );

  const avifSrcSet = [
    photo.urls.avif640 ? `${photo.urls.avif640} 640w` : null,
    photo.urls.avif1280 ? `${photo.urls.avif1280} 1280w` : null,
    photo.urls.avif2400 ? `${photo.urls.avif2400} 2400w` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const webpSrcSet = [
    photo.urls.webp640 ? `${photo.urls.webp640} 640w` : null,
    photo.urls.webp1280 ? `${photo.urls.webp1280} 1280w` : null,
    photo.urls.webp2400 ? `${photo.urls.webp2400} 2400w` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const fallbackSrc =
    photo.urls.webp1280 ??
    photo.urls.webp2400 ??
    photo.urls.webp640 ??
    photo.urls.avif1280 ??
    photo.urls.avif2400;

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${className}`}
      style={{
        backgroundColor: photo.dominantHex,
        backgroundImage: placeholderUrl ? `url(${placeholderUrl})` : undefined,
        backgroundSize: objectFit,
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
      }}
    >
      {fallbackSrc && (
        <picture>
          {avifSrcSet && (
            <source type="image/avif" srcSet={avifSrcSet} sizes={sizes} />
          )}
          {webpSrcSet && (
            <source type="image/webp" srcSet={webpSrcSet} sizes={sizes} />
          )}
          <img
            src={fallbackSrc}
            alt={photo.title}
            width={photo.width}
            height={photo.height}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            onLoad={() => setLoaded(true)}
            className={`h-full w-full transition-opacity duration-500 ${
              objectFit === "contain" ? "object-contain" : "object-cover"
            } ${loaded ? "opacity-100" : "opacity-0"}`}
          />
        </picture>
      )}
    </div>
  );
}
