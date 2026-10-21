import { env } from "@/lib/env";
import { arbeitnow } from "./arbeitnow";
import { remoteok } from "./remoteok";
import { remotive } from "./remotive";
import type { JobSource } from "./types";

/** Every known source. Add new adapters here. */
export const ALL_SOURCES: JobSource[] = [remotive, remoteok, arbeitnow];

export interface SourceStatus {
  id: string;
  name: string;
  homepage: string;
  category: JobSource["category"];
  enabled: boolean;
  disabledReason: string | null;
}

export function sourceStatus(source: JobSource): SourceStatus {
  const disabledByUser = env.JOB_SOURCES_DISABLED.includes(source.id);
  const reason = disabledByUser ? "Disabled in JOB_SOURCES_DISABLED" : source.disabledReason();
  return {
    id: source.id,
    name: source.name,
    homepage: source.homepage,
    category: source.category,
    enabled: reason === null,
    disabledReason: reason,
  };
}

export function enabledSources(): JobSource[] {
  return ALL_SOURCES.filter((s) => sourceStatus(s).enabled);
}

export function getSource(id: string): JobSource | undefined {
  return ALL_SOURCES.find((s) => s.id === id);
}
