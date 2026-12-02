"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Senha incorreta");
        return;
      }

      router.push("/admin");
      router.refresh();
    } catch {
      setError("Não foi possível autenticar. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--color-bg-canvas)] px-6">
      <div className="w-full max-w-md space-y-8 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-8">
        <div className="space-y-2 text-center">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[var(--color-accent-primary)] uppercase">
            Studio · Acesso Privado
          </p>
          <h1 className="font-serif text-4xl text-[var(--color-text-primary)]">
            José Alencar
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Digite a senha de administrador para gerenciar uploads, fila e álbuns.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-password"
              className="block font-mono text-xs text-[var(--color-text-muted)] uppercase"
            >
              Senha
            </label>
            <div className="flex items-center gap-2.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-3.5 py-2.5 focus-within:border-[var(--color-accent-primary)]">
              <Lock className="h-4 w-4 text-[var(--color-text-muted)]" />
              <input
                id="admin-password"
                type="password"
                required
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full bg-transparent text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full cursor-pointer rounded-lg bg-[var(--color-accent-primary)] px-4 py-3 text-sm font-semibold text-black transition hover:opacity-90 disabled:opacity-60"
          >
            {submitting ? "Entrando..." : "Entrar no Studio"}
          </button>
        </form>

        <div className="text-center">
          <Link
            href="/"
            className="text-xs text-[var(--color-text-muted)] transition hover:text-[var(--color-text-primary)]"
          >
            ← Voltar para o portfólio público
          </Link>
        </div>
      </div>
    </div>
  );
}
