"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, Loader2, Lock } from "lucide-react";

export function AlbumPasswordGate({
  slug,
  title,
  hasPassword,
  invalidToken = false,
}: {
  slug: string;
  title: string;
  hasPassword: boolean;
  invalidToken?: boolean;
}) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(
    invalidToken ? "Link de acesso inválido ou expirado." : null
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password.trim() || submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/albums/${encodeURIComponent(slug)}/unlock`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: password.trim() }),
        }
      );

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Senha incorreta.");
        return;
      }

      router.refresh();
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-4 py-16">
      <div className="w-full space-y-6 rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-7 text-center shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[var(--color-accent-primary)]/40 bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)]">
          <Lock className="h-5 w-5" />
        </div>

        <div className="space-y-1.5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--color-accent-primary)]">
            Álbum Privado
          </p>
          <h1 className="font-serif text-3xl text-[var(--color-text-primary)]">
            {title}
          </h1>
          <p className="text-xs text-[var(--color-text-secondary)]">
            {hasPassword
              ? "Digite a senha informada pelo fotógrafo para acessar esta galeria."
              : "Este álbum é restrito e pode ser acessado apenas pelo link direto de convite."}
          </p>
        </div>

        {hasPassword ? (
          <form onSubmit={handleSubmit} className="space-y-3 text-left">
            <div className="relative">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <input
                type="password"
                autoFocus
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite a senha do álbum"
                className="w-full rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] py-3 pr-3.5 pl-10 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-primary)] focus:outline-none"
              />
            </div>

            {error && (
              <p className="text-center text-xs text-red-400">{error}</p>
            )}

            <button
              type="submit"
              disabled={submitting || !password.trim()}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--color-accent-primary)] px-4 py-3 text-sm font-semibold text-black transition hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              <span>{submitting ? "Verificando..." : "Acessar Álbum"}</span>
            </button>
          </form>
        ) : (
          error && <p className="text-xs text-red-400">{error}</p>
        )}

        <div className="pt-2">
          <Link
            href="/albuns"
            className="text-xs text-[var(--color-text-muted)] transition hover:text-[var(--color-text-primary)]"
          >
            ← Voltar para Álbuns Públicos
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * When a visitor opens a private album using the direct ?chave= link,
 * silently persists the signed HttpOnly access cookie so clicking individual
 * photos, fullscreen slideshow, and ZIP downloads work seamlessly.
 */
export function AlbumShareTokenSync({
  slug,
  shareToken,
}: {
  slug: string;
  shareToken: string;
}) {
  const syncedRef = useRef(false);

  useEffect(() => {
    if (syncedRef.current || !shareToken) return;
    syncedRef.current = true;

    void fetch(`/api/albums/${encodeURIComponent(slug)}/unlock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shareToken }),
    }).catch(() => {
      // Non-blocking cookie sync
    });
  }, [slug, shareToken]);

  return null;
}
