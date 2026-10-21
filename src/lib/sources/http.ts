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

export interface FetchOptions {
  headers?: Record<string, string>;
  /** Overall time limit for the request, including the body. */
  timeoutMs?: number;
  /** JSON body; makes the request a POST. */
  body?: unknown;
}

export async function fetchText(
  url: string,
  { headers = {}, body, timeoutMs = TIMEOUT_MS }: FetchOptions = {},
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const host = new URL(url).host;
  let lastError: SourceHttpError | undefined;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    await waitForHostSlot(host);
    let res: Response;
    try {
      res = await fetchImpl(url, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/json, application/rss+xml;q=0.9, */*;q=0.8",
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === "TimeoutError";
      lastError = new SourceHttpError(timedOut ? `${host} timed out` : `Could not reach ${host}`);
      if (attempt < MAX_ATTEMPTS) await sleep(retryDelayMs(attempt, null));
      continue;
    }
    if (res.ok) {
      try {
        return await res.text();
      } catch (error) {
        // The time limit covers the body too: a slow, large download ends here.
        const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
        lastError = new SourceHttpError(timedOut ? `${host} timed out while downloading` : `Download from ${host} failed`);
        if (attempt < MAX_ATTEMPTS) await sleep(retryDelayMs(attempt, null));
        continue;
      }
    }

    lastError = new SourceHttpError(
      res.status === 401 || res.status === 403
        ? `${host} rejected the request (HTTP ${res.status}); check the API key in .env.local`
        : `${host} responded with HTTP ${res.status}`,
      res.status,
    );
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable) break;
    if (attempt < MAX_ATTEMPTS) await sleep(retryDelayMs(attempt, res.headers.get("retry-after")));
  }
  throw lastError ?? new SourceHttpError(`Request to ${host} failed`);
}

/**
 * Fetch through the database cache. A fresh cached copy is returned without a
 * request; if the request fails, a stale copy is used when one exists.
 * `parse` validates the body before it is cached.
 */
async function getCached<T>(
  url: string,
  { ttlMs, headers, body, cacheKey, timeoutMs }: GetJsonOptions,
  parse: (text: string) => T,
  log: (message: string) => void,
): Promise<T> {
  // Keyed APIs pass a cacheKey without the key, so secrets never reach the database.
  const key = cacheKey ?? (body === undefined ? url : `${url} ${JSON.stringify(body)}`);
  const cached = await db.httpCache.findUnique({ where: { key } });
  if (cached && Date.now() - cached.fetchedAt.getTime() < ttlMs) {
    return parse(cached.body);
  }

  let text: string;
  try {
    text = await fetchText(url, { headers, body, timeoutMs });
  } catch (error) {
    if (cached) {
      log(`${(error as Error).message}; using cached data from ${cached.fetchedAt.toISOString()}`);
      return parse(cached.body);
    }
    throw error;
  }

  const data = parse(text);
  await db.httpCache.upsert({
    where: { key },
    create: { key, body: text },
    update: { body: text, fetchedAt: new Date() },
  });
  return data;
}

export function getJsonCached<T>(url: string, options: GetJsonOptions, log: (message: string) => void = () => {}): Promise<T> {
  return getCached(
    url,
    options,
    (text) => {
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new SourceHttpError(`${new URL(url).host} returned invalid JSON`);
      }
    },
    log,
  );
}

/** Same as getJsonCached, for non-JSON responses such as RSS. */
export function getTextCached(url: string, options: GetJsonOptions, log: (message: string) => void = () => {}): Promise<string> {
  return getCached(url, options, (text) => text, log);
}
