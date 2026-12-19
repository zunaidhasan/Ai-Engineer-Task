"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, UploadCloud, FolderOpen, FileText, ShieldCheck, GitCompareArrows,
  PencilLine, Search, ListChecks, ScanText, ExternalLink,
} from "lucide-react";
import { API_BASE } from "@/lib/api";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/upload", label: "Upload", icon: UploadCloud },
  { href: "/documents", label: "Documents", icon: FolderOpen },
  { href: "/invoices", label: "Invoices", icon: FileText },
  { href: "/validation", label: "Validation Center", icon: ShieldCheck },
  { href: "/verification", label: "Cross-Verification", icon: GitCompareArrows },
  { href: "/review", label: "Manual Review", icon: PencilLine },
  { href: "/search", label: "Search", icon: Search },
  { href: "/jobs", label: "Job Monitoring", icon: ListChecks },
];

const TITLES: [RegExp, string][] = [
  [/^\/documents\/[^/]+/, "Document"],
  [/^\/invoices\/[^/]+/, "Invoice"],
  [/^\/documents\/?$/, "Documents"],
  [/^\/invoices\/?$/, "Invoices"],
  [/^\/upload\/?$/, "Upload"],
  [/^\/validation\/?$/, "Validation Center"],
  [/^\/verification\/?$/, "Cross-Verification"],
  [/^\/review\/?$/, "Manual Review"],
  [/^\/search\/?$/, "Search"],
  [/^\/jobs\/?$/, "Job Monitoring"],
  [/^\/?$/, "Dashboard"],
];

function pageTitle(pathname: string): string {
  for (const [re, title] of TITLES) if (re.test(pathname)) return title;
  return "Not found";
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2";

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const mobileNavRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.title = `${pageTitle(pathname)} · DocIntel`;
  }, [pathname]);

  // Keep the active item visible inside the horizontally scrolling mobile nav.
  useEffect(() => {
    const active = mobileNavRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    active?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="flex min-h-screen bg-gray-50">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-gray-200 bg-white md:flex">
        <Link
          href="/"
          className={`flex items-center gap-2.5 border-b border-gray-100 px-5 py-4 transition-colors hover:bg-gray-50 ${FOCUS_RING}`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
            <ScanText size={19} aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-base font-bold leading-tight tracking-tight text-gray-900">DocIntel</span>
            <span className="block truncate text-xs text-gray-500">AI Document Intelligence</span>
          </span>
        </Link>

        <nav aria-label="Primary" className="flex-1 space-y-0.5 overflow-y-auto p-3">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${FOCUS_RING} ${
                  active
                    ? "bg-indigo-50 font-semibold text-indigo-700"
                    : "font-medium text-gray-600 hover:bg-gray-100/70 hover:text-gray-900"
                }`}
              >
                <Icon size={17} aria-hidden="true" className={active ? "text-indigo-600" : "text-gray-400"} />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-gray-100 p-3">
          <a
            href={`${API_BASE}/docs`}
            target="_blank"
            rel="noreferrer"
            className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-800 ${FOCUS_RING}`}
          >
            <span className="truncate">API · {API_BASE.replace(/^https?:\/\//, "")}</span>
            <ExternalLink size={13} aria-hidden="true" className="shrink-0" />
          </a>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur md:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <Link href="/" className={`flex items-center gap-2 rounded-lg ${FOCUS_RING}`}>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <ScanText size={17} aria-hidden="true" />
              </span>
              <span className="text-sm font-bold tracking-tight text-gray-900">DocIntel</span>
            </Link>
            <span className="truncate text-xs font-medium text-gray-500">{pageTitle(pathname)}</span>
          </div>
          <div ref={mobileNavRef} className="scrollbar-none flex gap-1 overflow-x-auto px-3 pb-2">
            {NAV.map(({ href, label }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${FOCUS_RING} ${
                    active ? "bg-indigo-600 text-white" : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
