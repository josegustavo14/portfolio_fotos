"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BarChart3,
  Download,
  Eye,
  FolderOpen,
  Globe2,
  Image as ImageIcon,
  Maximize2,
  Monitor,
  RefreshCw,
  Search,
  Share2,
  SlidersHorizontal,
  Smartphone,
  Tablet,
  Trash2,
  Users,
} from "lucide-react";

type RangeKey = "7d" | "30d" | "90d" | "all";

interface AnalyticsResponse {
  range: RangeKey;
  summary: {
    pageViews: number;
    uniqueVisitors: number;
    photoViews: number;
    photoFullscreens: number;
    albumViews: number;
    albumSlideshows: number;
    downloads: number;
    downloadsByVariant: {
      original: number;
      "4k": number;
      web: number;
      albumZip: number;
    };
  };
  daily: {
    date: string;
    pageViews: number;
    photoViews: number;
    downloads: number;
  }[];
  topPhotos: {
    id: string;
    slug: string | null;
    title: string;
    previewUrl: string | null;
    dominantHex: string;
    views: number;
    fullscreens: number;
    downloads: number;
  }[];
  topAlbums: {
    id: string;
    slug: string | null;
    title: string;
    coverUrl: string | null;
    views: number;
    slideshows: number;
    downloads: number;
  }[];
  topPaths: { path: string; views: number }[];
  referrers: { name: string; count: number }[];
  locations: { label: string; country: string | null; count: number }[];
  devices: { mobile: number; desktop: number; tablet: number };
  searches: { term: string; count: number }[];
  filters: { label: string; count: number }[];
  recent: {
    id: string;
    eventType: string;
    path: string;
    label: string | null;
    referrer: string | null;
    location: string | null;
    device: string | null;
    createdAt: string;
  }[];
}

function formatDayShort(dateStr: string): string {
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}`;
}

function formatEventBadge(type: string): { label: string; cls: string } {
  switch (type) {
    case "page_view":
      return {
        label: "Página",
        cls: "border-zinc-600/60 bg-zinc-800/60 text-zinc-300",
      };
    case "photo_view":
      return {
        label: "Foto",
        cls: "border-[var(--color-accent-primary)]/40 bg-[var(--color-accent-primary)]/10 text-[var(--color-accent-primary)]",
      };
    case "photo_fullscreen":
      return {
        label: "Tela cheia",
        cls: "border-purple-500/40 bg-purple-500/10 text-purple-300",
      };
    case "photo_download":
      return {
        label: "Download",
        cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
      };
    case "album_view":
      return {
        label: "Álbum",
        cls: "border-sky-500/40 bg-sky-500/10 text-sky-300",
      };
    case "album_slideshow":
      return {
        label: "Slideshow",
        cls: "border-indigo-500/40 bg-indigo-500/10 text-indigo-300",
      };
    case "album_download":
      return {
        label: "ZIP Álbum",
        cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
      };
    case "search":
      return {
        label: "Busca",
        cls: "border-amber-500/40 bg-amber-500/10 text-amber-300",
      };
    case "filter":
      return {
        label: "Filtro",
        cls: "border-amber-500/40 bg-amber-500/10 text-amber-300",
      };
    default:
      return {
        label: type,
        cls: "border-zinc-600 bg-zinc-800 text-zinc-300",
      };
  }
}

function formatRelative(iso: string): string {
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  );
  if (diffSec < 60) return `há ${diffSec}s`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `há ${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `há ${hours}h`;
  return new Date(iso).toLocaleDateString("pt-BR");
}

function ProgressListCard({
  title,
  icon,
  items,
  emptyText,
}: {
  title: string;
  icon: React.ReactNode;
  items: { label: string; value: number; sub?: string }[];
  emptyText: string;
}) {
  const maxVal = Math.max(1, ...items.map((i) => i.value));

  return (
    <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5">
      <div className="flex items-center gap-2 text-sm font-medium text-[var(--color-text-primary)]">
        <span className="text-[var(--color-accent-primary)]">{icon}</span>
        <span>{title}</span>
      </div>

      {items.length === 0 ? (
        <p className="mt-4 text-xs text-[var(--color-text-muted)]">
          {emptyText}
        </p>
      ) : (
        <div className="mt-4 space-y-2.5">
          {items.map((item) => {
            const pct = Math.max(4, Math.round((item.value / maxVal) * 100));
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-mono text-[var(--color-text-primary)]">
                    {item.label}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-[var(--color-text-secondary)]">
                    {item.value}
                    {item.sub ? ` · ${item.sub}` : ""}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-elevated)]">
                  <div
                    className="h-full rounded-full bg-[var(--color-accent-primary)]/80"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AnalyticsPanel() {
  const [range, setRange] = useState<RangeKey>("30d");
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const loadAnalytics = useCallback(async (selectedRange: RangeKey) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/analytics?range=${selectedRange}`, {
        cache: "no-store",
      });
      if (res.ok) {
        setData((await res.json()) as AnalyticsResponse);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics(range);
  }, [range, loadAnalytics]);

  useEffect(() => {
    if (!confirmClear) return;
    const t = setTimeout(() => setConfirmClear(false), 4000);
    return () => clearTimeout(t);
  }, [confirmClear]);

  const handleClear = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setClearing(true);
    try {
      const res = await fetch("/api/admin/analytics", { method: "DELETE" });
      if (res.ok) {
        setConfirmClear(false);
        await loadAnalytics(range);
      }
    } finally {
      setClearing(false);
    }
  };

  const s = data?.summary;
  const totalDevices = data
    ? data.devices.mobile + data.devices.desktop + data.devices.tablet
    : 0;
  const dailyMax = Math.max(
    1,
    ...(data?.daily.map((d) => Math.max(d.pageViews, d.photoViews)) ?? [1])
  );

  return (
    <div className="space-y-6">
      {/* Controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["7d", "7 dias"],
              ["30d", "30 dias"],
              ["90d", "90 dias"],
              ["all", "Tudo"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 font-mono text-xs transition ${
                range === key
                  ? "border-[var(--color-accent-primary)] bg-[var(--color-accent-primary)]/15 text-[var(--color-accent-primary)]"
                  : "border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAnalytics(range)}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-1.5 font-mono text-xs text-[var(--color-text-secondary)] hover:border-[var(--color-accent-primary)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Atualizar</span>
          </button>

          <button
            type="button"
            disabled={clearing}
            onClick={() => void handleClear()}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs transition disabled:opacity-50 ${
              confirmClear
                ? "border-red-500 bg-red-600 text-white"
                : "border-[var(--color-border-subtle)] text-[var(--color-text-muted)] hover:border-red-500/40 hover:text-red-400"
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{confirmClear ? "Confirmar zerar?" : "Zerar dados"}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {(
          [
            {
              label: "Visitas",
              value: s?.pageViews ?? 0,
              icon: <Eye className="h-4 w-4" />,
            },
            {
              label: "Visitantes",
              value: s?.uniqueVisitors ?? 0,
              icon: <Users className="h-4 w-4" />,
            },
            {
              label: "Fotos vistas",
              value: s?.photoViews ?? 0,
              icon: <ImageIcon className="h-4 w-4" />,
            },
            {
              label: "Álbuns abertos",
              value: s?.albumViews ?? 0,
              icon: <FolderOpen className="h-4 w-4" />,
            },
            {
              label: "Tela cheia",
              value: (s?.photoFullscreens ?? 0) + (s?.albumSlideshows ?? 0),
              icon: <Maximize2 className="h-4 w-4" />,
            },
            {
              label: "Downloads",
              value: s?.downloads ?? 0,
              icon: <Download className="h-4 w-4" />,
            },
          ] as const
        ).map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4"
          >
            <div className="flex items-center justify-between text-[var(--color-accent-primary)]">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                {kpi.label}
              </span>
              {kpi.icon}
            </div>
            <p className="mt-2 font-serif text-3xl text-[var(--color-text-primary)]">
              {loading && !data ? "—" : kpi.value.toLocaleString("pt-BR")}
            </p>
          </div>
        ))}
      </div>

      {/* Daily Activity Chart */}
      {data && data.daily.length > 0 && (
        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium text-[var(--color-text-primary)]">
              <BarChart3 className="h-4 w-4 text-[var(--color-accent-primary)]" />
              <span>Atividade diária</span>
            </div>
            <div className="flex items-center gap-4 font-mono text-[11px] text-[var(--color-text-muted)]">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--color-accent-primary)]" />
                Visitas
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Fotos clicadas
              </span>
            </div>
          </div>

          <div className="mt-5 flex h-40 items-end gap-1.5">
            {data.daily.map((day) => {
              const pvPct = Math.round((day.pageViews / dailyMax) * 100);
              const phPct = Math.round((day.photoViews / dailyMax) * 100);
              return (
                <div
                  key={day.date}
                  title={`${formatDayShort(day.date)}: ${day.pageViews} visitas · ${day.photoViews} fotos · ${day.downloads} downloads`}
                  className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                >
                  <div className="flex h-full w-full items-end justify-center gap-0.5">
                    <div
                      className="w-full max-w-[14px] rounded-t bg-[var(--color-accent-primary)]/85 transition group-hover:bg-[var(--color-accent-primary)]"
                      style={{
                        height: `${day.pageViews > 0 ? Math.max(6, pvPct) : 2}%`,
                        opacity: day.pageViews > 0 ? 1 : 0.2,
                      }}
                    />
                    <div
                      className="w-full max-w-[14px] rounded-t bg-emerald-400/80 transition group-hover:bg-emerald-300"
                      style={{
                        height: `${day.photoViews > 0 ? Math.max(6, phPct) : 0}%`,
                      }}
                    />
                  </div>
                  {(data.daily.length <= 10 ||
                    data.daily.indexOf(day) % 5 === 0 ||
                    data.daily.indexOf(day) === data.daily.length - 1) && (
                    <span className="font-mono text-[9px] text-[var(--color-text-muted)]">
                      {formatDayShort(day.date)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Top Photos & Top Albums */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--color-text-primary)]">
            <ImageIcon className="h-4 w-4 text-[var(--color-accent-primary)]" />
            <span>Fotos mais clicadas</span>
          </div>

          {!data || data.topPhotos.length === 0 ? (
            <p className="mt-4 text-xs text-[var(--color-text-muted)]">
              Nenhuma visualização de foto registrada neste período ainda.
              (Suas próprias visitas logado como admin são ignoradas.)
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {data.topPhotos.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center gap-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-2.5"
                >
                  <span className="w-5 text-center font-mono text-xs text-[var(--color-text-muted)]">
                    {idx + 1}
                  </span>
                  <div
                    className="h-11 w-11 shrink-0 overflow-hidden rounded border border-[var(--color-border-subtle)]"
                    style={{ backgroundColor: p.dominantHex }}
                  >
                    {p.previewUrl && (
                      <img
                        src={p.previewUrl}
                        alt={p.title}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    {p.slug ? (
                      <Link
                        href={`/foto/${p.slug}`}
                        target="_blank"
                        className="block truncate text-xs font-medium text-[var(--color-text-primary)] hover:text-[var(--color-accent-primary)]"
                      >
                        {p.title}
                      </Link>
                    ) : (
                      <p className="truncate text-xs font-medium text-[var(--color-text-primary)]">
                        {p.title}
                      </p>
                    )}
                    <p className="mt-0.5 font-mono text-[11px] text-[var(--color-text-muted)]">
                      {p.views} views · {p.fullscreens} tela cheia ·{" "}
                      {p.downloads} dl
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--color-text-primary)]">
            <FolderOpen className="h-4 w-4 text-[var(--color-accent-primary)]" />
            <span>Álbuns mais abertos</span>
          </div>

          {!data || data.topAlbums.length === 0 ? (
            <p className="mt-4 text-xs text-[var(--color-text-muted)]">
              Nenhuma abertura de álbum registrada neste período ainda.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {data.topAlbums.map((a, idx) => (
                <div
                  key={a.id}
                  className="flex items-center gap-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-2.5"
                >
                  <span className="w-5 text-center font-mono text-xs text-[var(--color-text-muted)]">
                    {idx + 1}
                  </span>
                  <div className="h-11 w-11 shrink-0 overflow-hidden rounded border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)]">
                    {a.coverUrl && (
                      <img
                        src={a.coverUrl}
                        alt={a.title}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    {a.slug ? (
                      <Link
                        href={`/albuns/${a.slug}`}
                        target="_blank"
                        className="block truncate text-xs font-medium text-[var(--color-text-primary)] hover:text-[var(--color-accent-primary)]"
                      >
                        {a.title}
                      </Link>
                    ) : (
                      <p className="truncate text-xs font-medium text-[var(--color-text-primary)]">
                        {a.title}
                      </p>
                    )}
                    <p className="mt-0.5 font-mono text-[11px] text-[var(--color-text-muted)]">
                      {a.views} aberturas · {a.slideshows} slideshows ·{" "}
                      {a.downloads} ZIPs
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Breakdown Grid: Pages, Referrers, Locations, Devices/Downloads */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <ProgressListCard
          title="Páginas / locais mais acessados"
          icon={<Activity className="h-4 w-4" />}
          items={(data?.topPaths ?? []).map((p) => ({
            label: p.path,
            value: p.views,
          }))}
          emptyText="Sem visitas registradas neste período."
        />

        <ProgressListCard
          title="Origem do tráfego (WhatsApp, Instagram, Google...)"
          icon={<Share2 className="h-4 w-4" />}
          items={(data?.referrers ?? []).map((r) => ({
            label: r.name,
            value: r.count,
          }))}
          emptyText="Sem origens registradas neste período."
        />

        <ProgressListCard
          title="Regiões & Cidades"
          icon={<Globe2 className="h-4 w-4" />}
          items={(data?.locations ?? []).map((l) => ({
            label: l.label,
            value: l.count,
          }))}
          emptyText="Localizações aparecem automaticamente em produção na Vercel."
        />

        <div className="space-y-4 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--color-text-primary)]">
            <Smartphone className="h-4 w-4 text-[var(--color-accent-primary)]" />
            <span>Dispositivos & Downloads</span>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {(
              [
                {
                  label: "Mobile",
                  val: data?.devices.mobile ?? 0,
                  icon: <Smartphone className="h-3.5 w-3.5" />,
                },
                {
                  label: "Desktop",
                  val: data?.devices.desktop ?? 0,
                  icon: <Monitor className="h-3.5 w-3.5" />,
                },
                {
                  label: "Tablet",
                  val: data?.devices.tablet ?? 0,
                  icon: <Tablet className="h-3.5 w-3.5" />,
                },
              ] as const
            ).map((d) => {
              const pct =
                totalDevices > 0 ? Math.round((d.val / totalDevices) * 100) : 0;
              return (
                <div
                  key={d.label}
                  className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3 text-center"
                >
                  <div className="flex items-center justify-center gap-1 text-xs text-[var(--color-text-muted)]">
                    {d.icon}
                    <span>{d.label}</span>
                  </div>
                  <p className="mt-1 font-mono text-lg font-semibold text-[var(--color-text-primary)]">
                    {pct}%
                  </p>
                  <p className="font-mono text-[10px] text-[var(--color-text-muted)]">
                    {d.val} visitas
                  </p>
                </div>
              );
            })}
          </div>

          <div className="border-t border-[var(--color-border-subtle)] pt-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
              Downloads por formato
            </p>
            <div className="mt-2 grid grid-cols-4 gap-2 font-mono text-xs">
              {(
                [
                  ["Original", s?.downloadsByVariant.original ?? 0],
                  ["4K", s?.downloadsByVariant["4k"] ?? 0],
                  ["Web", s?.downloadsByVariant.web ?? 0],
                  ["ZIP Álbum", s?.downloadsByVariant.albumZip ?? 0],
                ] as const
              ).map(([label, val]) => (
                <div
                  key={label}
                  className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-2.5 py-2 text-center"
                >
                  <p className="text-[10px] text-[var(--color-text-muted)]">
                    {label}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-emerald-400">
                    {val}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Searches & Filters */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <ProgressListCard
          title="Termos mais buscados"
          icon={<Search className="h-4 w-4" />}
          items={(data?.searches ?? []).map((x) => ({
            label: x.term,
            value: x.count,
          }))}
          emptyText="Nenhuma busca registrada ainda."
        />

        <ProgressListCard
          title="Filtros & cores mais usados"
          icon={<SlidersHorizontal className="h-4 w-4" />}
          items={(data?.filters ?? []).map((f) => ({
            label: f.label,
            value: f.count,
          }))}
          emptyText="Nenhum filtro usado ainda."
        />
      </div>

      {/* Recent Activity */}
      <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--color-text-primary)]">
            <Activity className="h-4 w-4 text-[var(--color-accent-primary)]" />
            <span>Atividade recente</span>
          </div>
          <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
            Suas visitas logado como admin não são contabilizadas
          </span>
        </div>

        {!data || data.recent.length === 0 ? (
          <p className="mt-4 text-xs text-[var(--color-text-muted)]">
            Nenhum evento recente. Teste abrindo o site em uma aba anônima ou
            pelo celular!
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border-subtle)] text-[10px] uppercase text-[var(--color-text-muted)]">
                  <th className="py-2 pr-3">Quando</th>
                  <th className="py-2 pr-3">Tipo</th>
                  <th className="py-2 pr-3">Página / Item</th>
                  <th className="py-2 pr-3">Origem</th>
                  <th className="py-2 pr-3">Local</th>
                  <th className="py-2">Disp.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]/50">
                {data.recent.map((ev) => {
                  const badge = formatEventBadge(ev.eventType);
                  return (
                    <tr key={ev.id} className="text-[var(--color-text-secondary)]">
                      <td className="whitespace-nowrap py-2 pr-3 text-[11px] text-[var(--color-text-muted)]">
                        {formatRelative(ev.createdAt)}
                      </td>
                      <td className="whitespace-nowrap py-2 pr-3">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="max-w-[260px] truncate py-2 pr-3 text-[var(--color-text-primary)]">
                        {ev.label ? `${ev.label} (${ev.path})` : ev.path}
                      </td>
                      <td className="whitespace-nowrap py-2 pr-3 text-[11px]">
                        {ev.referrer ?? "Direto"}
                      </td>
                      <td className="whitespace-nowrap py-2 pr-3 text-[11px] text-[var(--color-text-muted)]">
                        {ev.location ?? "—"}
                      </td>
                      <td className="whitespace-nowrap py-2 text-[11px] text-[var(--color-text-muted)]">
                        {ev.device ?? "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
