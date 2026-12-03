"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, FolderHeart, Images, Moon, Search, Sun } from "lucide-react";
import { usePortfolioTheme } from "./ThemeProvider";

export function Header() {
  const pathname = usePathname();
  const { theme, toggleTheme } = usePortfolioTheme();

  const navItems = [
    { href: "/", label: "Hoje", icon: Compass },
    { href: "/galeria", label: "Galeria", icon: Images },
    { href: "/albuns", label: "Álbuns", icon: FolderHeart },
  ];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <>
      <header className="sticky top-0 z-30 h-16 border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)]/90 backdrop-blur-md md:h-20">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between px-4 sm:px-6 md:px-16">
          <Link href="/" className="flex items-center gap-2.5 sm:gap-3">
            <img
              src="/logo-ja.svg"
              alt="JA"
              width={32}
              height={32}
              className="h-7 w-7 rounded-lg sm:h-8 sm:w-8"
            />
            <span className="font-serif text-2xl tracking-tight text-[var(--color-text-primary)] sm:text-3xl">
              José Alencar
            </span>
            <span className="hidden font-sans text-[11px] font-semibold tracking-[0.14em] text-[var(--color-text-muted)] uppercase lg:inline">
              Fotografia
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-8 md:flex">
            {navItems.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`text-sm transition-colors ${
                    active
                      ? "font-medium text-[var(--color-text-primary)]"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/galeria"
              aria-label="Buscar fotografias"
              className="flex items-center gap-2 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-2 font-mono text-xs text-[var(--color-text-muted)] transition hover:border-[var(--color-accent-primary)] md:px-3.5 md:py-2"
            >
              <Search className="h-4 w-4 md:h-3.5 md:w-3.5" />
              <span className="hidden md:inline">Buscar...</span>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Alternar modo claro e escuro"
              className="flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-3 py-2 font-mono text-xs text-[var(--color-accent-primary)] transition active:scale-95 hover:border-[var(--color-accent-primary)] md:px-3.5"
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

      {/* Mobile Floating Glass Bottom Tab Bar */}
      <nav
        aria-label="Navegação principal"
        className="fixed right-4 bottom-3 left-4 z-40 mx-auto max-w-sm rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]/92 px-2 py-1.5 shadow-2xl backdrop-blur-xl md:hidden"
        style={{
          marginBottom: "env(safe-area-inset-bottom, 0px)",
        }}
      >
        <div className="grid grid-cols-3 gap-1">
          {navItems.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-medium transition active:scale-95 ${
                  active
                    ? "bg-[var(--color-bg-elevated)] text-[var(--color-accent-primary)]"
                    : "text-[var(--color-text-secondary)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
