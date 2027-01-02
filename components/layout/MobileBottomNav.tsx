"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Compass,
  CalendarClock,
  History,
  MoreHorizontal,
  ExternalLink,
  User as UserIcon,
  LogOut,
  X,
} from "lucide-react";
import { useState, useEffect } from "react";
import { useAuthModal } from "@/store/useAuthModal";
import { useSession, signOut } from "@/lib/auth-client";

const PRIMARY_TABS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/search", label: "Library", icon: Compass },
  { href: "/schedule", label: "Schedule", icon: CalendarClock },
  { href: "/continue-watching", label: "Recents", icon: History },
] as const;

export function MobileBottomNav() {
  const pathname = usePathname();
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const { openModal } = useAuthModal();
  const { data: session, isPending } = useSession();

  // Close tray on Escape
  useEffect(() => {
    if (!isMoreOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMoreOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isMoreOpen]);

  const isRouteActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      {isMoreOpen && (
        <div
          aria-hidden="true"
          className="xl:hidden fixed inset-0 z-40 bg-black/60"
          onClick={() => setIsMoreOpen(false)}
        />
      )}

      {isMoreOpen && (
        <div
          id="mobile-more-tray"
          role="dialog"
          aria-label="More navigation links"
          className="xl:hidden fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom,0px))] z-50 bg-void-black border-t border-outline-variant/40 px-4 py-4 animate-in slide-in-from-bottom-2 duration-200"
        >
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-outline-variant/20">
            <span className="font-label-caps text-xs uppercase tracking-widest text-on-surface-variant">
              More
            </span>
            <button
              type="button"
              aria-label="Close more menu"
              onClick={() => setIsMoreOpen(false)}
              className="p-1.5 text-on-surface-variant hover:text-white active:scale-95 transition-transform"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col gap-1">
            {isPending ? (
              <div className="h-11 w-full bg-surface-container animate-pulse" />
            ) : session ? (
              <>
                <Link
                  href="/profile"
                  onClick={() => setIsMoreOpen(false)}
                  className="flex items-center gap-3 px-2 py-3 text-on-surface hover:text-cyber-cyan active:scale-[0.98] transition-transform"
                >
                  <span className="w-7 h-7 bg-cyber-cyan text-void-black font-headline-lg text-xs font-bold flex items-center justify-center uppercase clip-chip shrink-0">
                    {session.user.name.charAt(0)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-headline-lg text-sm text-white truncate">
                      {session.user.name}
                    </p>
                    <p className="font-label-caps text-[11px] text-on-surface-variant truncate">
                      Profile &amp; Watchlist
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    signOut();
                    setIsMoreOpen(false);
                  }}
                  className="flex items-center gap-3 px-2 py-3 text-left text-neon-crimson hover:text-white active:scale-[0.98] transition-transform font-label-caps text-xs uppercase tracking-wider"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Log Out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsMoreOpen(false);
                  openModal("login");
                }}
                className="flex items-center gap-3 px-2 py-3 text-left text-neon-crimson hover:text-white active:scale-[0.98] transition-transform font-label-caps text-xs uppercase tracking-wider"
              >
                <UserIcon className="w-4 h-4 shrink-0" />
                <span>Log In / Sign Up</span>
              </button>
            )}

            <div className="my-2 h-px bg-outline-variant/20" />

            <a
              href="https://flicmovies.me"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsMoreOpen(false)}
              className="flex items-center justify-between px-2 py-3 text-on-surface-variant hover:text-cyber-cyan active:scale-[0.98] transition-transform font-label-caps text-xs uppercase tracking-wider"
            >
              <span>Movies &amp; TV Shows</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-70" />
            </a>
            <a
              href="https://sports.flicmovies.me"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsMoreOpen(false)}
              className="flex items-center justify-between px-2 py-3 text-on-surface-variant hover:text-cyber-cyan active:scale-[0.98] transition-transform font-label-caps text-xs uppercase tracking-wider"
            >
              <span>Sports</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-70" />
            </a>
          </div>
        </div>
      )}

      <nav
        aria-label="Mobile navigation"
        className="xl:hidden fixed bottom-0 inset-x-0 z-50 bg-void-black/95 border-t border-outline-variant/30 pb-[env(safe-area-inset-bottom,0px)] transform-gpu"
      >
        <div className="grid grid-cols-5 h-15">
          {PRIMARY_TABS.map(({ href, label, icon: Icon }) => {
            const active = isRouteActive(href);
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setIsMoreOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 transition-[transform,color] duration-150 active:scale-95 ${
                  active
                    ? "text-neon-crimson"
                    : "text-on-surface-variant hover:text-white"
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-4 h-0.5 bg-neon-crimson"
                  />
                )}
                <Icon className="w-5 h-5" />
                <span className="font-label-caps text-[10px] uppercase tracking-wider leading-none">
                  {label}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            aria-label="Open more links"
            aria-expanded={isMoreOpen}
            aria-controls="mobile-more-tray"
            onClick={() => setIsMoreOpen((prev) => !prev)}
            className={`relative flex flex-col items-center justify-center gap-1 transition-[transform,color] duration-150 active:scale-95 ${
              isMoreOpen || pathname === "/profile"
                ? "text-neon-crimson"
                : "text-on-surface-variant hover:text-white"
            }`}
          >
            {(isMoreOpen || pathname === "/profile") && (
              <span
                aria-hidden="true"
                className="absolute top-0 inset-x-4 h-0.5 bg-neon-crimson"
              />
            )}
            <MoreHorizontal className="w-5 h-5" />
            <span className="font-label-caps text-[10px] uppercase tracking-wider leading-none">
              More
            </span>
          </button>
        </div>
      </nav>
    </>
  );
}
