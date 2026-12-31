import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="size-6" aria-hidden="true">
      <rect x="1" y="8" width="20" height="10" rx="1.4" fill="currentColor" />
      <rect x="21" y="12" width="8" height="3" rx="0.6" fill="currentColor" />
      <circle cx="10" cy="23" r="2.6" fill="currentColor" />
      <circle cx="22" cy="23" r="2.6" fill="currentColor" />
    </svg>
  );
}

function NavLink({
  to,
  children,
  exact = false,
}: {
  to: "/" | "/trailers" | "/tires";
  children: ReactNode;
  exact?: boolean;
}) {
  return (
    <Link to={to} activeOptions={{ exact }} className="navlink">
      {children}
    </Link>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-t-4 border-b border-t-pine border-b-line bg-card">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Link to="/" className="flex items-center gap-3" activeOptions={{ exact: true }}>
            <span className="grid size-11 place-items-center rounded-sm bg-pine text-card">
              <Mark />
            </span>
            <span>
              <span className="block font-display text-2xl leading-none tracking-tight text-ink">Lotline</span>
              <span className="mt-1 block text-sm text-ink-faint">Trailer and tire book</span>
            </span>
          </Link>
          <nav className="grid grid-cols-3 gap-1 sm:flex" aria-label="Sections">
            <NavLink to="/" exact>
              Overview
            </NavLink>
            <NavLink to="/trailers">Trailers</NavLink>
            <NavLink to="/tires">Tires</NavLink>
          </nav>
        </div>
      </header>
      <div className="border-b border-line bg-pine text-card">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-sm font-semibold">Source file for your computer</p>
          <a
            href="/lotline-source.zip"
            download="lotline-source.zip"
            className="inline-flex h-10 items-center justify-center rounded-md bg-card px-4 text-sm font-semibold text-pine"
          >
            Download lotline-source.zip
          </a>
        </div>
      </div>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
