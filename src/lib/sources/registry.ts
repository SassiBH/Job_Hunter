import { env } from "@/lib/env";
import { adzuna } from "./adzuna";
import { arbeitnow } from "./arbeitnow";
import { greenhouse } from "./greenhouse";
import { himalayas } from "./himalayas";
import { jooble } from "./jooble";
import { jsearch } from "./jsearch";
import { lever } from "./lever";
import { remoteok } from "./remoteok";
import { remotive } from "./remotive";
import type { JobSource } from "./types";
import { weworkremotely } from "./weworkremotely";

/** Every known source. Add new adapters here. */
export const ALL_SOURCES: JobSource[] = [
  // Remote boards (no key)
  remotive,
  remoteok,
  weworkremotely,
  himalayas,
  // Visa / Europe (no key)
  arbeitnow,
  // General search APIs (key needed; skipped without one)
  adzuna,
  jooble,
  jsearch,
  // Company boards (configure company slugs)
  greenhouse,
  lever,
];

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
