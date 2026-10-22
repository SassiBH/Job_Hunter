import { env } from "@/lib/env";
import { adzuna } from "./adzuna";
import { arbeitnow } from "./arbeitnow";
import { ashby } from "./ashby";
import { greenhouse } from "./greenhouse";
import { himalayas } from "./himalayas";
import { jobicy } from "./jobicy";
import { jooble } from "./jooble";
import { jsearch } from "./jsearch";
import { keejob } from "./keejob";
import { landingjobs } from "./landingjobs";
import { lever } from "./lever";
import { recruitee } from "./recruitee";
import { remoteok } from "./remoteok";
import { remotive } from "./remotive";
import { smartrecruiters } from "./smartrecruiters";
import { tanitjobs } from "./tanitjobs";
import { tunisietravail } from "./tunisietravail";
import type { JobSource } from "./types";
import { weworkremotely } from "./weworkremotely";
import { workingnomads } from "./workingnomads";

/** Every known source. Add new adapters here. */
export const ALL_SOURCES: JobSource[] = [
  // Remote boards (no key)
  remotive,
  remoteok,
  weworkremotely,
  himalayas,
  jobicy,
  workingnomads,
  // Visa / Europe (no key)
  arbeitnow,
  landingjobs,
  // Tunisia (no key)
  tanitjobs,
  keejob,
  tunisietravail,
  // General search APIs (key needed; skipped without one)
  adzuna,
  jooble,
  jsearch,
  // Company boards (configure company slugs)
  greenhouse,
  lever,
  ashby,
  recruitee,
  smartrecruiters,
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
