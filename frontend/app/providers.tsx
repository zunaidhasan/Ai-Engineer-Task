"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

export function Providers({ children }: { children: React.ReactNode }) {
  const [qc] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Do not retry client errors (404/422/…); retry a transient server/network failure once.
            retry: (failureCount, error: any) =>
              (error?.status ?? 0) >= 500 || !error?.status ? failureCount < 1 : false,
            refetchOnWindowFocus: false,
            staleTime: 3000,
          },
        },
      })
  );
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}
