import Link from "next/link";
import { WaveLogo } from "@/components/ui/WaveLogo";

export function Footer() {
  return (
    <footer className="bg-void-black border-t border-outline-variant/40 mt-auto z-10 relative pb-20 xl:pb-0">
      <div className="px-margin-mobile md:px-margin-desktop py-8 flex flex-col lg:flex-row items-center justify-between gap-6">
        <Link
          href="/"
          className="flex items-center group whitespace-nowrap active:scale-95 transition-transform"
          aria-label="Wave Anime Home"
        >
          <WaveLogo variant="full" size="md" />
        </Link>

        <nav
          aria-label="Footer navigation"
          className="grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center gap-x-8 gap-y-3 text-center font-label-caps text-xs tracking-widest uppercase"
        >
          <Link className="text-on-surface-variant hover:text-cyber-cyan transition-colors duration-200 whitespace-nowrap active:scale-95" href="/">
            Home
          </Link>
          <Link className="text-on-surface-variant hover:text-cyber-cyan transition-colors duration-200 whitespace-nowrap active:scale-95" href="/search">
            Library
          </Link>
          <Link className="text-on-surface-variant hover:text-cyber-cyan transition-colors duration-200 whitespace-nowrap active:scale-95" href="/schedule">
            Schedule
          </Link>
          <Link className="text-on-surface-variant hover:text-cyber-cyan transition-colors duration-200 whitespace-nowrap active:scale-95" href="/continue-watching">
            Recents
          </Link>
          <a className="text-on-surface-variant hover:text-cyber-cyan transition-colors duration-200 whitespace-nowrap active:scale-95" href="https://flicmovies.me" target="_blank" rel="noopener noreferrer">
            Movies &amp; TV Shows
          </a>
          <a className="text-on-surface-variant hover:text-cyber-cyan transition-colors duration-200 whitespace-nowrap active:scale-95" href="https://sports.flicmovies.me" target="_blank" rel="noopener noreferrer">
            Sports
          </a>
        </nav>
      </div>

      <div className="border-t border-outline-variant/20 px-margin-mobile md:px-margin-desktop py-4 flex items-center justify-center lg:justify-between">
        <span className="font-label-caps text-xs tracking-widest text-on-surface-variant/75">
          &copy; {new Date().getFullYear()} WAVE ANIME
        </span>
      </div>
    </footer>
  );
}
