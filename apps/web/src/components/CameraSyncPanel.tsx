"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Camera,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  ShieldAlert,
  Terminal,
  Trash2,
} from "lucide-react";

interface TokenStatus {
  configured: boolean;
  updatedAt: string | null;
}

export function CameraSyncPanel() {
  const [status, setStatus] = useState<TokenStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [showRawCommand, setShowRawCommand] = useState(false);
  const [cameraFilter, setCameraFilter] = useState("FinePix S2980");
  const [deleteAfterSync, setDeleteAfterSync] = useState(true);
  const [fixInvalidDates, setFixInvalidDates] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/camera-sync/token", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as TokenStatus;
        setStatus(data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleGenerateToken = async () => {
    if (
      status?.configured &&
      !window.confirm(
        "Gerar um novo token vai revogar imediatamente o token anterior em outros Macs configurados. Continuar?"
      )
    ) {
      return;
    }

    setWorking(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/camera-sync/token", {
        method: "POST",
      });
      const data = (await res.json()) as {
        token?: string;
        updatedAt?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        throw new Error(data.error ?? "Falha ao gerar token");
      }
      setFreshToken(data.token);
      setStatus({ configured: true, updatedAt: data.updatedAt ?? null });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao gerar token");
    } finally {
      setWorking(false);
    }
  };

  const handleRevokeToken = async () => {
    if (
      !window.confirm(
        "Revogar o token de sync? Todos os Macs configurados deixarão de enviar fotos até receberem um novo token."
      )
    ) {
      return;
    }

    setWorking(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/camera-sync/token", {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Falha ao revogar token");
      setFreshToken(null);
      setStatus({ configured: false, updatedAt: null });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao revogar token");
    } finally {
      setWorking(false);
    }
  };

  const queryParams = new URLSearchParams({
    camera: cameraFilter.trim() || "*",
    delete: String(deleteAfterSync),
    fixDates: String(fixInvalidDates),
  }).toString();

  const installCommand = freshToken
    ? `curl -fsSL -H "Authorization: Bearer ${freshToken}" "${origin}/api/admin/camera-sync/install?${queryParams}" | bash`
    : "";

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setError("Não foi possível copiar para a área de transferência.");
    }
  };

  const handleDownloadCommandFile = async () => {
    if (!freshToken) return;
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/camera-sync/install?file=command&${queryParams}`,
        {
          headers: { Authorization: `Bearer ${freshToken}` },
        }
      );
      if (!res.ok) throw new Error("Falha ao baixar instalador");
      const text = await res.text();
      const blob = new Blob([text], { type: "text/x-shellscript" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "Instalar-Portfolio-Camera-Sync.command";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao baixar instalador"
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[var(--color-accent-primary)]">
              <Camera className="h-4 w-4" />
              <span className="font-mono text-[11px] uppercase tracking-[0.12em]">
                macOS · ImageCaptureCore + Sharp + LaunchAgent
              </span>
            </div>
            <h2 className="font-serif text-2xl text-[var(--color-text-primary)]">
              Sincronização Automática ao Conectar a Câmera
            </h2>
            <p className="max-w-2xl text-sm text-[var(--color-text-secondary)]">
              Instale o agente nativo em qualquer Mac com um único comando. Ao
              plugar e ligar a câmera USB, ele baixa as fotos, compara o{" "}
              <span className="font-mono text-xs text-[var(--color-text-primary)]">
                SHA-256
              </span>{" "}
              com o acervo, gera as variantes WebP/4K/EXIF/OKLCH, publica direto
              no R2 e apaga da câmera apenas o que foi confirmado na nuvem.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {loading ? (
              <span className="rounded-full border border-[var(--color-border-subtle)] px-3 py-1 font-mono text-xs text-[var(--color-text-muted)]">
                Carregando...
              </span>
            ) : status?.configured ? (
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs text-emerald-400">
                ● Token Ativo
              </span>
            ) : (
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 font-mono text-xs text-amber-400">
                ○ Token Não Gerado
              </span>
            )}
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <label
              htmlFor="camera-filter-input"
              className="block font-mono text-[11px] uppercase tracking-wider text-[var(--color-text-muted)]"
            >
              Filtro de Câmera USB
            </label>
            <input
              id="camera-filter-input"
              type="text"
              value={cameraFilter}
              onChange={(e) => setCameraFilter(e.target.value)}
              placeholder="FinePix S2980 ou *"
              className="w-full rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 py-2 font-mono text-xs text-[var(--color-text-primary)] focus:border-[var(--color-accent-primary)] focus:outline-none"
            />
            <p className="text-[11px] text-[var(--color-text-muted)]">
              Use <span className="font-mono">*</span> para aceitar qualquer
              câmera USB PTP.
            </p>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3.5">
            <input
              type="checkbox"
              checked={deleteAfterSync}
              onChange={(e) => setDeleteAfterSync(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--color-accent-primary)]"
            />
            <span className="space-y-0.5 text-xs">
              <span className="block font-medium text-[var(--color-text-primary)]">
                Apagar da câmera após confirmar
              </span>
              <span className="block text-[var(--color-text-muted)]">
                Remove somente fotos publicadas como READY ou duplicatas exatas
                (SHA-256).
              </span>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3.5">
            <input
              type="checkbox"
              checked={fixInvalidDates}
              onChange={(e) => setFixInvalidDates(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--color-accent-primary)]"
            />
            <span className="space-y-0.5 text-xs">
              <span className="block font-medium text-[var(--color-text-primary)]">
                Ignorar datas zeradas (&lt; 2005)
              </span>
              <span className="block text-[var(--color-text-muted)]">
                Evita publicar fotos com data 2000-01-02 quando a bateria da
                câmera zera.
              </span>
            </span>
          </label>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={working}
            onClick={() => void handleGenerateToken()}
            className="flex cursor-pointer items-center gap-2 rounded-lg bg-[var(--color-accent-primary)] px-4 py-2.5 text-xs font-semibold text-black transition hover:opacity-90 disabled:opacity-50"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>
              {status?.configured
                ? "Gerar Novo Token & Comando"
                : "Gerar Token & Comando de Instalação"}
            </span>
          </button>

          {status?.configured && (
            <button
              type="button"
              disabled={working}
              onClick={() => void handleRevokeToken()}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400 transition hover:bg-red-500/20 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Revogar Token</span>
            </button>
          )}

          {status?.updatedAt && (
            <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
              Última geração:{" "}
              {new Date(status.updatedAt).toLocaleString("pt-BR")}
            </span>
          )}
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {freshToken && (
        <div className="space-y-4 rounded-xl border border-[var(--color-accent-primary)]/40 bg-[var(--color-bg-surface)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--color-accent-primary)]">
                Instalador Pronto · Token Gerado
              </p>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Clique em <strong>Copiar Comando</strong> e cole no{" "}
                <strong>Terminal</strong> de qualquer Mac. O token fica oculto
                por segurança e não é exibido novamente ao recarregar a página.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void copyText("install", installCommand)}
                className="flex cursor-pointer items-center gap-2 rounded-lg bg-[var(--color-accent-primary)] px-4 py-2.5 font-mono text-xs font-semibold text-black transition hover:opacity-90"
              >
                {copiedKey === "install" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>
                  {copiedKey === "install"
                    ? "Comando Copiado!"
                    : "Copiar Comando"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleDownloadCommandFile()}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 py-2.5 font-mono text-xs text-[var(--color-text-secondary)] hover:border-[var(--color-accent-primary)] hover:text-[var(--color-text-primary)]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Baixar .command</span>
              </button>

              <button
                type="button"
                onClick={() => setShowRawCommand((v) => !v)}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 py-2.5 font-mono text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                title={showRawCommand ? "Ocultar comando" : "Mostrar comando"}
              >
                {showRawCommand ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
                <span>{showRawCommand ? "Ocultar" : "Ver"}</span>
              </button>
            </div>
          </div>

          {showRawCommand && (
            <pre className="overflow-x-auto rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-4 font-mono text-xs leading-relaxed text-emerald-300">
              <code>{installCommand}</code>
            </pre>
          )}
        </div>
      )}

      <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-6">
        <div className="flex items-center gap-2 text-[var(--color-text-primary)]">
          <Terminal className="h-4 w-4 text-[var(--color-accent-primary)]" />
          <h3 className="text-sm font-medium">
            Comandos úteis no Mac após instalar
          </h3>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {(
            [
              [
                "dry-run",
                "Testar sem enviar nem apagar",
                "~/.portfolio-camera-sync/bin/portfolio-camera-sync dry-run",
              ],
              [
                "once",
                "Forçar sincronização agora",
                "~/.portfolio-camera-sync/bin/portfolio-camera-sync once",
              ],
              [
                "logs",
                "Acompanhar logs em tempo real",
                "~/.portfolio-camera-sync/bin/portfolio-camera-sync logs",
              ],
              [
                "uninstall",
                "Desinstalar do Mac",
                "~/.portfolio-camera-sync/bin/portfolio-camera-sync uninstall",
              ],
            ] as const
          ).map(([key, label, cmd]) => (
            <div
              key={key}
              className="flex items-center justify-between gap-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--color-text-primary)]">
                  {label}
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--color-text-muted)]">
                  {cmd}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void copyText(key, cmd)}
                className="shrink-0 cursor-pointer rounded-md border border-[var(--color-border-subtle)] p-1.5 text-[var(--color-text-secondary)] hover:border-[var(--color-accent-primary)] hover:text-[var(--color-text-primary)]"
                title="Copiar comando"
              >
                {copiedKey === key ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
