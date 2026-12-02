"use client";

import { useState } from "react";
import type { HistogramData } from "@portfolio/shared";

interface RgbHistogramProps {
  data: HistogramData;
  luminance: number;
}

function buildAreaPath(values: number[], width: number, height: number): string {
  if (values.length === 0) return "";
  const step = width / Math.max(1, values.length - 1);
  const points = values.map((v, idx) => {
    const x = (idx * step).toFixed(1);
    const y = (height - Math.max(0, Math.min(1, v)) * (height - 8)).toFixed(1);
    return `${x} ${y}`;
  });
  return `M 0 ${height} L ${points.join(" L ")} L ${width} ${height} Z`;
}

export function RgbHistogram({ data, luminance }: RgbHistogramProps) {
  const [channels, setChannels] = useState({
    r: true,
    g: true,
    b: true,
    luma: false,
  });

  const width = 360;
  const height = 88;
  const keyLabel =
    luminance <= 0.45
      ? "Low-Key · Modo Dark"
      : luminance >= 0.55
        ? "High-Key · Modo Light"
        : "Mid-Key · Equilibrada";

  const toggle = (k: keyof typeof channels) =>
    setChannels((prev) => ({ ...prev, [k]: !prev[k] }));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold tracking-[0.08em] text-[var(--color-text-muted)] uppercase">
          Histograma RGB &amp; Luz
        </span>
        <div className="flex items-center gap-1.5 font-mono text-xs">
          {(["r", "g", "b", "luma"] as const).map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => toggle(ch)}
              className={`cursor-pointer rounded px-1.5 py-0.5 uppercase transition ${
                channels[ch]
                  ? "bg-[var(--color-bg-elevated)] text-[var(--color-accent-primary)]"
                  : "text-[var(--color-text-muted)] opacity-50"
              }`}
            >
              {ch === "luma" ? "L" : ch}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[88px] w-full"
          preserveAspectRatio="none"
        >
          <line x1="90" y1="0" x2="90" y2={height} stroke="var(--color-border-subtle)" strokeWidth="1" />
          <line x1="180" y1="0" x2="180" y2={height} stroke="var(--color-border-subtle)" strokeWidth="1" />
          <line x1="270" y1="0" x2="270" y2={height} stroke="var(--color-border-subtle)" strokeWidth="1" />

          {channels.b && (
            <path
              d={buildAreaPath(data.b, width, height)}
              fill="#3B82F6"
              fillOpacity={0.32}
              stroke="#3B82F6"
              strokeWidth="1.4"
            />
          )}
          {channels.g && (
            <path
              d={buildAreaPath(data.g, width, height)}
              fill="#22C55E"
              fillOpacity={0.26}
              stroke="#22C55E"
              strokeWidth="1.4"
            />
          )}
          {channels.r && (
            <path
              d={buildAreaPath(data.r, width, height)}
              fill="#EF4444"
              fillOpacity={0.26}
              stroke="#EF4444"
              strokeWidth="1.4"
            />
          )}
          {channels.luma && (
            <path
              d={buildAreaPath(data.luma, width, height)}
              fill="#FAFAF9"
              fillOpacity={0.2}
              stroke="#FAFAF9"
              strokeWidth="1.4"
            />
          )}
        </svg>
        <p className="mt-2 font-mono text-[11px] text-[var(--color-text-secondary)]">
          Claridade OKLCH: L = {luminance.toFixed(2)} ({keyLabel})
        </p>
      </div>
    </div>
  );
}
