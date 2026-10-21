import { db } from "@/lib/db";
import type { GetJsonOptions } from "./types";

const USER_AGENT = "AI-Job-Hunter/0.1 (personal job search tool)";
const TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = 3;
/** Minimum gap between two requests to the same host. */
const MIN_INTERVAL_MS = 1_500;

export class SourceHttpError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = "SourceHttpError";
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Per-host queue so concurrent calls to one host are spaced out.
const hostQueues = new Map<string, Promise<void>>();

async function waitForHostSlot(host: string) {
  const previous = hostQueues.get(host) ?? Promise.resolve();
  let release!: () => void;
  const slot = new Promise<void>((resolve) => (release = resolve));
  hostQueues.set(host, previous.then(() => slot));
  await previous;
  // Hold the slot for MIN_INTERVAL_MS after this request starts.
  setTimeout(release, MIN_INTERVAL_MS);
}

function retryDelayMs(attempt: number, retryAfter: string | null): number {
  const seconds = retryAfter ? Number(retryAfter) : NaN;
  if (Number.isFinite(seconds)) return Math.min(seconds * 1000, 30_000);
  return 1000 * 2 ** (attempt - 1);
}

export async function fetchText(
  url: string,
  headers: Record<string, string> = {},
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const host = new URL(url).host;
  let lastError: SourceHttpError | undefined;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    await waitForHostSlot(host);
    let res: Response;
    try {
      res = await fetchImpl(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...headers },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === "TimeoutError";
      lastError = new SourceHttpError(timedOut ? `${host} timed out` : `Could not reach ${host}`);
      if (attempt < MAX_ATTEMPTS) await sleep(retryDelayMs(attempt, null));
      continue;
    }
    if (res.ok) return res.text();

    lastError = new SourceHttpError(`${host} responded with HTTP ${res.status}`, res.status);
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable) break;
    if (attempt < MAX_ATTEMPTS) await sleep(retryDelayMs(attempt, res.headers.get("retry-after")));
  }
  throw lastError ?? new SourceHttpError(`Request to ${host} failed`);
}

/**
 * GET a JSON URL through the database cache. A fresh cached copy is returned
 * without a request; if the request fails, a stale copy is used when one exists.
 */
export async function getJsonCached<T>(
  url: string,
  { ttlMs, headers }: GetJsonOptions,
  log: (message: string) => void = () => {},
): Promise<T> {
  const cached = await db.httpCache.findUnique({ where: { key: url } });
  if (cached && Date.now() - cached.fetchedAt.getTime() < ttlMs) {
    return JSON.parse(cached.body) as T;
  }

  let body: string;
  try {
    body = await fetchText(url, headers);
  } catch (error) {
    if (cached) {
      log(`${(error as Error).message}; using cached data from ${cached.fetchedAt.toISOString()}`);
      return JSON.parse(cached.body) as T;
    }
    throw error;
  }

  let data: T;
  try {
    data = JSON.parse(body) as T;
  } catch {
    throw new SourceHttpError(`${new URL(url).host} returned invalid JSON`);
  }
  await db.httpCache.upsert({
    where: { key: url },
    create: { key: url, body },
    update: { body, fetchedAt: new Date() },
  });
  return data;
}
