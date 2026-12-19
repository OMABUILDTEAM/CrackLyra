"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { LinkButton } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { CloseIcon, MenuIcon } from "@/components/ui/Icons";
import { NAV_ITEMS } from "@/lib/landing-data";

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-all duration-200 ${
        scrolled
          ? "border-b border-line bg-canvas/90 backdrop-blur-md"
          : "border-b border-transparent bg-canvas/75 backdrop-blur-sm"
      }`}
    >
      <Container>
        <nav
          className="flex h-[68px] items-center justify-between gap-4"
          aria-label="Primary navigation"
        >
          <BrandLogo />

          <div className="hidden items-center gap-7 md:flex">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-[14px] font-medium text-ink-secondary transition-colors hover:text-ink"
              >
                {item.label}
              </a>
            ))}
          </div>

          <div className="hidden items-center gap-2.5 md:flex">
            <LinkButton href="/login" variant="ghost" size="sm">
              Log in
            </LinkButton>
            <LinkButton href="/signup" variant="primary" size="sm">
              Get Started
            </LinkButton>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-card text-ink transition-colors hover:bg-stone-soft md:hidden"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <CloseIcon className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
          </button>
        </nav>
      </Container>

      {menuOpen ? (
        <div className="border-t border-line bg-canvas md:hidden">
          <Container className="py-5">
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-[15px] font-medium text-ink-secondary transition-colors hover:bg-stone-soft hover:text-ink"
                >
                  {item.label}
                </a>
              ))}
            </div>
            <div className="mt-4 flex flex-col gap-2.5 border-t border-line pt-4">
              <Link
                href="/login"
                onClick={() => setMenuOpen(false)}
                className="flex h-10.5 items-center justify-center rounded-lg border border-line-strong bg-card text-sm font-medium text-ink transition-colors hover:bg-stone-soft"
              >
                Log in
              </Link>
              <Link
                href="/signup"
                onClick={() => setMenuOpen(false)}
                className="flex h-10.5 items-center justify-center rounded-lg bg-ink text-sm font-medium text-white transition-colors hover:bg-[#1e242c]"
              >
                Get Started
              </Link>
            </div>
          </Container>
        </div>
      ) : null}
    </header>
  );
}
