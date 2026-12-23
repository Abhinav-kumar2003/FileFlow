"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const NAV = [
  { href: "/tools?c=pdf", label: "PDF" },
  { href: "/tools?c=convert", label: "Convert" },
  { href: "/tools?c=image", label: "Image" },
  { href: "/tools?c=media", label: "Audio · Video" },
  { href: "/tools?c=ai", label: "AI" },
];

export default function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="site-header">
      <div className="wrap header-inner">
        <Link href="/" className="logo" aria-label="FileFlow home">
          <span className="seal" aria-hidden>
            f*
          </span>
          FileFlow
        </Link>
        <nav className="nav-links hidden md:flex" aria-label="Tool categories">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={pathname === n.href.split("?")[0] && n.href === pathname ? "active" : ""}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 flex-none">
          <Link href="/history" className="btn btn-ghost btn-sm hidden sm:inline-flex">
            History
          </Link>
          <Link href="/tools" className="btn btn-primary btn-sm hidden sm:inline-flex">
            All 45 tools
          </Link>
          <Link href="/tools" className="btn btn-primary btn-sm sm:hidden" aria-label="All tools">
            Tools
          </Link>
          <button
            className="btn btn-ghost btn-sm md:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label="Menu"
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </div>
      {open && (
        <div className="wrap anim-fade pb-4 md:hidden">
          <div className="card p-3 flex flex-col gap-1">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                className="rounded-full px-4 py-2 font-semibold text-[15px] text-ink2 hover:bg-bg2"
              >
                {n.label}
              </Link>
            ))}
            <Link
              href="/history"
              onClick={() => setOpen(false)}
              className="rounded-full px-4 py-2 font-semibold text-[15px] text-ink2 hover:bg-bg2"
            >
              History
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
