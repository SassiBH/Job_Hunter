"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/fetcher";
import type { SourceStatus } from "@/lib/sources/registry";

/** Source list from /api/sources, plus a lookup for display names. */
export function useSources() {
  const [sources, setSources] = useState<SourceStatus[]>([]);
  useEffect(() => {
    apiFetch<SourceStatus[]>("/api/sources").then(setSources).catch(() => setSources([]));
  }, []);
  const byId = Object.fromEntries(sources.map((s) => [s.id, s]));
  const nameOf = (id: string) => byId[id]?.name ?? id;
  return { sources, byId, nameOf };
}
