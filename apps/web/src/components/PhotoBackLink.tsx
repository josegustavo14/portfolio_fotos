"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface PhotoBackLinkProps {
  fallbackHref: string;
  fallbackLabel: string;
  /** When true, prefers returning specifically to fallbackHref unless history already matches it */
  preferExplicitTarget?: boolean;
}

function labelForSameOriginPath(pathname: string): string | null {
  if (pathname === "/") return "← Voltar para Início";
  if (pathname === "/galeria") return "← Voltar para Galeria";
  if (pathname === "/albuns") return "← Voltar para Álbuns";
  if (pathname.startsWith("/albuns/")) return "← Voltar ao álbum";
  if (pathname.startsWith("/admin")) return "← Voltar para Admin";
  return null;
}

export function PhotoBackLink({
  fallbackHref,
  fallbackLabel,
  preferExplicitTarget = false,
}: PhotoBackLinkProps) {
  const router = useRouter();
  const [label, setLabel] = useState(fallbackLabel);
  const [canUseHistoryBack, setCanUseHistoryBack] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const ref = document.referrer;
    if (!ref || window.history.length <= 1) return;

    try {
      const refUrl = new URL(ref);
      if (refUrl.origin !== window.location.origin) return;

      const refPath = refUrl.pathname;
      if (refPath === window.location.pathname) return;

      if (preferExplicitTarget) {
        // Use router.back() only if referrer is the exact target page (preserves scroll position)
        if (refPath === fallbackHref) {
          setCanUseHistoryBack(true);
        }
        return;
      }

      const detected = labelForSameOriginPath(refPath);
      if (detected) {
        setLabel(detected);
        setCanUseHistoryBack(true);
      }
    } catch {
      // Ignore malformed referrer
    }
  }, [fallbackHref, preferExplicitTarget]);

  if (canUseHistoryBack) {
    return (
      <button
        type="button"
        onClick={() => router.back()}
        className="inline-block cursor-pointer text-sm text-[var(--color-text-secondary)] transition hover:text-[var(--color-text-primary)]"
      >
        {label}
      </button>
    );
  }

  return (
    <Link
      href={fallbackHref}
      className="inline-block text-sm text-[var(--color-text-secondary)] transition hover:text-[var(--color-text-primary)]"
    >
      {label}
    </Link>
  );
}
