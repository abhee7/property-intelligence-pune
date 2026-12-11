import "server-only";
import https from "node:https";
import { prisma } from "@/lib/db/client";
import { recordProviderRun } from "@/lib/providers/health";

export type ExternalErrorCode = "TIMEOUT" | "HTTP" | "RATE_LIMITED" | "AUTH" | "NETWORK" | "PARSE";

export class ExternalError extends Error {
  constructor(readonly provider: string, readonly code: ExternalErrorCode, message: string, readonly status?: number) {
    super(message);
    this.name = "ExternalError";
  }
}

export interface FetchExternalOptions {
  provider: string;
  headers?: Record<string, string>;
  timeoutMs?: number; // default 10000
  /** uses node:https instead of fetch so a slow TLS handshake can exceed undici's fixed 10 s connect limit */
  connectTimeoutMs?: number;
  retries?: number; // default 2; only network errors, 429 and 5xx are retried
  minIntervalMs?: number; // spacing between calls to this provider within this process
  cacheTtlMs?: number; // enables ExternalCache
  cacheKey?: string; // use when the URL carries a secret
  parse?: "json" | "text";
  /** records retrieved, written to the ProviderRun row */
  count?: (data: any) => number;
}

const SECRET_PARAMS = /([?&](?:apiKey|api_key|key|token|access_token)=)[^&\s#]*/gi;
export const stripSecrets = (s: string) => s.replace(SECRET_PARAMS, "$1***");

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const MAX_BACKOFF_MS = 10_000;

// one promise chain per provider: each call waits for the previous one plus the minimum interval
const chains = new Map<string, Promise<void>>();
function spaced(provider: string, minIntervalMs: number): Promise<void> {
  const prev = chains.get(provider) ?? Promise.resolve();
  const next: Promise<void> = prev.then(() => sleep(minIntervalMs));
  chains.set(provider, next);
  return prev;
}

// GET over node:https, returned as a Response so the code below treats it like fetch
function httpsGet(url: string, headers: Record<string, string> | undefined, connectTimeoutMs: number, signal: AbortSignal): Promise<Response> {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: "GET", headers, signal }, (r) => {
      const chunks: Buffer[] = [];
      r.on("data", (c) => chunks.push(c));
      r.on("error", reject);
      r.on("end", () => {
        const h = new Headers();
        for (const [k, v] of Object.entries(r.headers)) if (v !== undefined) h.set(k, String(v));
        const status = r.statusCode ?? 0;
        resolve(new Response(status === 204 || status === 304 ? null : Buffer.concat(chunks), { status, headers: h }));
      });
    });
    req.on("error", reject);
    req.on("socket", (socket) => {
      const t = setTimeout(() => req.destroy(new Error(`connect timed out after ${connectTimeoutMs} ms`)), connectTimeoutMs);
      socket.once("secureConnect", () => clearTimeout(t));
      socket.once("close", () => clearTimeout(t));
    });
    req.end();
  });
}

function retryAfterMs(res: Response): number | null {
  const h = res.headers?.get?.("retry-after");
  if (!h) return null;
  const secs = Number(h);
  if (Number.isFinite(secs)) return Math.min(secs * 1000, MAX_BACKOFF_MS);
  const date = Date.parse(h);
  return Number.isNaN(date) ? null : Math.min(Math.max(date - Date.now(), 0), MAX_BACKOFF_MS);
}

async function readCache(key: string): Promise<{ data: any; fetchedAt: string } | null> {
  try {
    const row = await prisma.externalCache.findUnique({ where: { key } });
    if (!row || row.expiresAt.getTime() <= Date.now()) return null;
    return { data: JSON.parse(row.value), fetchedAt: row.createdAt.toISOString() };
  } catch {
    return null; // a cache problem must never break a lookup
  }
}

async function writeCache(key: string, provider: string, data: unknown, ttlMs: number) {
  const value = JSON.stringify(data);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMs);
  try {
    await prisma.externalCache.upsert({
      where: { key },
      create: { key, provider, value, expiresAt, createdAt: now },
      update: { provider, value, expiresAt, createdAt: now },
    });
  } catch {
    /* ignore */
  }
}

export async function fetchExternal<T = unknown>(
  url: string,
  opts: FetchExternalOptions,
): Promise<{ data: T; cached: boolean; fetchedAt: string }> {
  const { provider, timeoutMs = 10_000, retries = 2, parse = "json" } = opts;
  const cacheKey = opts.cacheTtlMs ? `${provider}:${opts.cacheKey ?? stripSecrets(url)}` : null;

  if (cacheKey) {
    const hit = await readCache(cacheKey);
    if (hit) return { data: hit.data as T, cached: true, fetchedAt: hit.fetchedAt };
  }

  const started = Date.now();
  try {
    let lastErr: ExternalError | null = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (opts.minIntervalMs) await spaced(provider, opts.minIntervalMs);
      let wait = Math.min(500 * 2 ** attempt, MAX_BACKOFF_MS);
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        let res: Response;
        try {
          res = opts.connectTimeoutMs
            ? await httpsGet(url, opts.headers, opts.connectTimeoutMs, controller.signal)
            : await fetch(url, { headers: opts.headers, signal: controller.signal });
        } catch (e: any) {
          clearTimeout(timer);
          lastErr = controller.signal.aborted
            ? new ExternalError(provider, "TIMEOUT", `${provider} did not answer within ${timeoutMs} ms.`)
            : new ExternalError(provider, "NETWORK", stripSecrets(`Couldn't reach ${provider}: ${e?.message || e}`));
          throw lastErr;
        }
        clearTimeout(timer);

        if (res.status === 401 || res.status === 403) {
          throw new ExternalError(provider, "AUTH", `${provider} rejected the credentials (HTTP ${res.status}).`, res.status);
        }
        if (res.status === 429 || res.status >= 500) {
          const ra = retryAfterMs(res);
          if (ra !== null) wait = ra;
          lastErr = new ExternalError(
            provider,
            res.status === 429 ? "RATE_LIMITED" : "HTTP",
            `${provider} answered HTTP ${res.status}.`,
            res.status,
          );
          throw lastErr;
        }
        if (!res.ok) throw new ExternalError(provider, "HTTP", `${provider} answered HTTP ${res.status}.`, res.status);

        let data: any;
        try {
          data = parse === "text" ? await res.text() : await res.json();
        } catch {
          throw new ExternalError(provider, "PARSE", `${provider} returned a response that could not be read.`, res.status);
        }
        const fetchedAt = new Date().toISOString();
        if (cacheKey) await writeCache(cacheKey, provider, data, opts.cacheTtlMs!);
        await recordProviderRun({
          provider,
          ok: true,
          records: opts.count ? opts.count(data) : undefined,
          durationMs: Date.now() - started,
        });
        return { data: data as T, cached: false, fetchedAt };
      } catch (e) {
        const retryable = e === lastErr; // only the network / timeout / 429 / 5xx errors set lastErr
        if (!retryable || attempt === retries) throw e;
        await sleep(wait);
      }
    }
    throw lastErr!; // unreachable
  } catch (e: any) {
    const err = e instanceof ExternalError ? e : new ExternalError(provider, "NETWORK", stripSecrets(String(e?.message || e)));
    await recordProviderRun({ provider, ok: false, error: err.message, durationMs: Date.now() - started });
    throw err;
  }
}
