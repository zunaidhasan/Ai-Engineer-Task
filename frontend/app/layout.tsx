"use client";
import "./globals.css";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import {
  LayoutDashboard, UploadCloud, FolderOpen, FileText, ShieldCheck, GitCompareArrows,
  PencilLine, Search, ListChecks,
} from "lucide-react";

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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } }));
  return (
    <html lang="en">
      <body className="bg-gray-50 text-gray-900 antialiased">
        <QueryClientProvider client={qc}>
          <div className="flex min-h-screen">
            <aside className="hidden w-60 shrink-0 flex-col border-r border-gray-200 bg-white md:flex">
              <div className="border-b border-gray-100 px-5 py-4">
                <div className="text-base font-bold text-gray-900">DocIntel</div>
                <div className="text-xs text-gray-500">AI Document Intelligence</div>
              </div>
              <nav className="flex-1 space-y-1 p-3">
                {NAV.map(({ href, label, icon: Icon }) => {
                  const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
                  return (
                    <Link key={href} href={href}
                      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${active ? "bg-indigo-50 text-indigo-700" : "text-gray-600 hover:bg-gray-50"}`}>
                      <Icon size={17} /> {label}
                    </Link>
                  );
                })}
              </nav>
              <div className="border-t border-gray-100 p-3 text-xs text-gray-400">
                API: localhost:8000 · /docs
              </div>
            </aside>
            <main className="min-w-0 flex-1">
              <nav className="flex gap-1 overflow-x-auto border-b border-gray-200 bg-white px-3 py-2 md:hidden">
                {NAV.map(({ href, label }) => (
                  <Link key={href} href={href} className="whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50">{label}</Link>
                ))}
              </nav>
              <div className="mx-auto max-w-7xl p-4 sm:p-6">{children}</div>
            </main>
          </div>
        </QueryClientProvider>
      </body>
    </html>
  );
}
