"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Moon, Search, Sun } from "lucide-react";
import { usePortfolioTheme } from "./ThemeProvider";

export function Header() {
  const pathname = usePathname();
  const { theme, toggleTheme } = usePortfolioTheme();

  const navItems = [
    { href: "/", label: "Hoje" },
    { href: "/galeria", label: "Galeria" },
    { href: "/albuns", label: "Álbuns" },
  ];

  return (
    <header className="sticky top-0 z-30 h-20 border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)]/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between px-6 md:px-16">
        <Link href="/" className="flex items-center gap-3">
          <img
            src="/logo-ja.svg"
            alt="JA"
            width={32}
            height={32}
            className="h-8 w-8 rounded-lg"
          />
          <span className="font-serif text-3xl tracking-tight text-[var(--color-text-primary)]">
            José Alencar
          </span>
          <span className="hidden font-sans text-[11px] font-semibold tracking-[0.14em] text-[var(--color-text-muted)] uppercase sm:inline">
            Fotografia
          </span>
        </Link>

        <nav className="flex items-center gap-8">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-sm transition-colors ${
                  active
                    ? "text-[var(--color-text-primary)]"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href="/galeria"
            className="hidden items-center gap-2 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3.5 py-2 font-mono text-xs text-[var(--color-text-muted)] transition hover:border-[var(--color-accent-primary)] md:flex"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Busca semântica...</span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Alternar modo claro e escuro"
            className="flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-3.5 py-2 font-mono text-xs text-[var(--color-accent-primary)] transition hover:border-[var(--color-accent-primary)]"
          >
            {theme === "dark" ? (
              <>
                <Moon className="h-3.5 w-3.5" />
                <span>Dark</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5" />
                <span>Light</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
