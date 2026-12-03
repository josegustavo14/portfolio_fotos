"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { thumbHashToDataURL } from "thumbhash";
import type { PublicPhoto } from "@/lib/photos";

interface PhotoImageProps {
  photo: Pick<
    PublicPhoto,
    | "title"
    | "width"
    | "height"
    | "thumbhash"
    | "placeholderDataUrl"
    | "dominantHex"
    | "urls"
  >;
  sizes?: string;
  priority?: boolean;
  className?: string;
  objectFit?: "cover" | "contain";
  prefetchHighRes?: boolean;
}

const prefetchedUrls = new Set<string>();

function prefetchUrlOnce(url: string | null) {
  if (!url || prefetchedUrls.has(url) || typeof window === "undefined") return;
  prefetchedUrls.add(url);
  const img = new window.Image();
  img.decoding = "async";
  img.src = url;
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
  prefetchHighRes = true,
}: PhotoImageProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);

  const placeholderUrl = useMemo(
    () => photo.placeholderDataUrl ?? decodeThumbHashToDataUrl(photo.thumbhash),
    [photo.placeholderDataUrl, photo.thumbhash]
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
    photo.urls.webp960 ? `${photo.urls.webp960} 960w` : null,
    photo.urls.webp1280 ? `${photo.urls.webp1280} 1280w` : null,
    photo.urls.webp2400 ? `${photo.urls.webp2400} 2400w` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const highResUrl = photo.urls.avif2400 ?? photo.urls.webp2400;
  const fallbackSrc =
    photo.urls.webp1280 ??
    photo.urls.webp960 ??
    photo.urls.webp2400 ??
    photo.urls.webp640 ??
    photo.urls.avif1280 ??
    photo.urls.avif2400;

  // Handle cached / SSR images that already finished loading before React hydration
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [fallbackSrc, avifSrcSet, webpSrcSet]);

  const triggerPrefetch = () => {
    if (prefetchHighRes) {
      prefetchUrlOnce(highResUrl);
    }
  };

  return (
    <div
      onMouseEnter={triggerPrefetch}
      onTouchStart={triggerPrefetch}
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
            ref={imgRef}
            src={fallbackSrc}
            alt={photo.title}
            width={photo.width}
            height={photo.height}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            decoding="async"
            onLoad={() => setLoaded(true)}
            onError={() => setLoaded(true)}
            className={`h-full w-full transition-opacity duration-300 ${
              objectFit === "contain" ? "object-contain" : "object-cover"
            } ${loaded ? "opacity-100" : "opacity-0"}`}
          />
        </picture>
      )}
    </div>
  );
}
