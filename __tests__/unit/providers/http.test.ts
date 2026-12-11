import { EventEmitter } from "node:events";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const cacheStore = new Map<string, any>();
const runs: any[] = [];
vi.mock("@/lib/db/client", () => ({
  prisma: {
    externalCache: {
      findUnique: vi.fn(async ({ where }: any) => cacheStore.get(where.key) ?? null),
      upsert: vi.fn(async ({ create }: any) => { cacheStore.set(create.key, create); }),
    },
    providerRun: { create: vi.fn(async ({ data }: any) => { runs.push(data); }), findMany: vi.fn(async () => []) },
  },
}));

const httpsRequest = vi.hoisted(() => vi.fn());
vi.mock("node:https", () => ({ default: { request: httpsRequest } }));

import { fetchExternal, ExternalError } from "@/lib/external/http";

const res = (status: number, body: unknown = {}, headers: Record<string, string> = {}) =>
  ({ ok: status < 400, status, headers: new Headers(headers), json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(() => { cacheStore.clear(); runs.length = 0; });
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe("fetchExternal", () => {
  it("returns data and records a run with the count", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(res(200, { items: [1, 2, 3] }));
    const r = await fetchExternal<any>("https://x.test/a", { provider: "t", count: (d) => d.items.length });
    expect(r.cached).toBe(false);
    expect(r.data.items).toHaveLength(3);
    expect(runs[0]).toMatchObject({ provider: "t", ok: true, records: 3 });
  });

  it("uses node:https when connectTimeoutMs is set", async () => {
    const f = vi.spyOn(globalThis, "fetch");
    httpsRequest.mockImplementation((_u: string, _o: any, cb: any) => {
      const req: any = new EventEmitter();
      req.end = () => {
        const r: any = new EventEmitter();
        r.statusCode = 200;
        r.headers = { "content-type": "text/plain" };
        cb(r);
        r.emit("data", Buffer.from("hello "));
        r.emit("data", Buffer.from("world"));
        r.emit("end");
      };
      return req;
    });
    const r = await fetchExternal<string>("https://x.test/a", { provider: "t", parse: "text", connectTimeoutMs: 30_000 });
    expect(r.data).toBe("hello world");
    expect(httpsRequest).toHaveBeenCalledTimes(1);
    expect(f).not.toHaveBeenCalled();
    expect(runs[0]).toMatchObject({ provider: "t", ok: true });
  });

  it("retries a 503 then succeeds", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(res(503, {}, { "retry-after": "0" })).mockResolvedValueOnce(res(200, { ok: 1 }));
    const r = await fetchExternal<any>("https://x.test/a", { provider: "t" });
    expect(r.data.ok).toBe(1);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("does not retry a 400", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(res(400));
    await expect(fetchExternal("https://x.test/a", { provider: "t" })).rejects.toMatchObject({ code: "HTTP", status: 400 });
    expect(f).toHaveBeenCalledTimes(1);
    expect(runs[0]).toMatchObject({ ok: false });
  });

  it("maps 401 to AUTH without retrying", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(res(401));
    await expect(fetchExternal("https://x.test/a", { provider: "t" })).rejects.toMatchObject({ code: "AUTH" });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("gives up with RATE_LIMITED after the retries", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(res(429, {}, { "retry-after": "0" }));
    await expect(fetchExternal("https://x.test/a", { provider: "t", retries: 1 })).rejects.toMatchObject({ code: "RATE_LIMITED" });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("waits for Retry-After before retrying", async () => {
    vi.useFakeTimers();
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(res(429, {}, { "retry-after": "3" })).mockResolvedValueOnce(res(200, {}));
    const p = fetchExternal("https://x.test/a", { provider: "t" });
    await vi.advanceTimersByTimeAsync(2900);
    expect(f).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(200);
    await p;
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("times out", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((_u, init) => new Promise((_r, rej) => {
      (init as RequestInit).signal!.addEventListener("abort", () => rej(new Error("aborted")));
    }));
    await expect(fetchExternal("https://x.test/a", { provider: "t", timeoutMs: 20, retries: 0 })).rejects.toMatchObject({ code: "TIMEOUT" });
  });

  it("never leaks a query-string secret in the error", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("connect failed https://x.test/a?apiKey=SECRET123&q=1"));
    const err = await fetchExternal("https://x.test/a?apiKey=SECRET123", { provider: "t", retries: 0 }).catch((e) => e);
    expect(err).toBeInstanceOf(ExternalError);
    expect(err.code).toBe("NETWORK");
    expect(err.message).not.toContain("SECRET123");
    expect(JSON.stringify(runs)).not.toContain("SECRET123");
  });

  it("serves a cache hit without fetching, ignores expired rows", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(res(200, { n: 1 }));
    await fetchExternal("https://x.test/a", { provider: "t", cacheTtlMs: 60_000 });
    const hit = await fetchExternal<any>("https://x.test/a", { provider: "t", cacheTtlMs: 60_000 });
    expect(hit.cached).toBe(true);
    expect(hit.data.n).toBe(1);
    expect(f).toHaveBeenCalledTimes(1);

    for (const row of cacheStore.values()) row.expiresAt = new Date(Date.now() - 1000);
    const again = await fetchExternal("https://x.test/a", { provider: "t", cacheTtlMs: 60_000 });
    expect(again.cached).toBe(false);
    expect(f).toHaveBeenCalledTimes(2);
  });
});
