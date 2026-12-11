import { describe, it, expect, vi, afterEach } from "vitest";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db/client", () => ({ prisma: { providerRun: { findMany, create: vi.fn() } } }));
vi.mock("@/providers/news", () => ({
  checks: [{
    id: "gdelt",
    check: async ({ live }: { live: boolean }) => ({
      id: "gdelt", name: "GDELT", category: "news", state: live ? "CONNECTED" : "NOT_CONFIGURED",
      enabled: true, configured: true, lastError: null, docsUrl: "https://gdelt.test", costNote: "Free",
    }),
  }],
}));

// keep unit tests off the network: the real checks call OSM, Nominatim and Overpass when live
vi.mock("@/providers/maps", () => ({ checks: [] }));
vi.mock("@/providers/courts", () => ({ checks: [] }));
vi.mock("@/providers/property-market", () => ({ checks: [] }));
vi.mock("@/providers/land-records", () => ({ checks: [] }));

import { getAllProviderHealth } from "@/lib/providers/health";

afterEach(() => { delete process.env.ENABLE_ECOURTS; delete process.env.ECOURTS_API_KEY; findMany.mockReset(); });

describe("getAllProviderHealth", () => {
  it("merges run stats into each provider", async () => {
    findMany.mockResolvedValue([
      { provider: "gdelt", ok: false, records: 0, error: "HTTP 503", createdAt: new Date("2026-01-03") },
      { provider: "gdelt", ok: true, records: 5, error: null, createdAt: new Date("2026-01-02") },
      { provider: "gdelt", ok: true, records: 7, error: null, createdAt: new Date("2026-01-01") },
    ]);
    const g = (await getAllProviderHealth({ live: true })).find((p) => p.id === "gdelt")!;
    expect(g.state).toBe("CONNECTED");
    expect(g.recordsRetrieved).toBe(12);
    expect(g.lastSuccessAt).toBe("2026-01-02T00:00:00.000Z");
    expect(g.lastError).toBe("HTTP 503");
  });

  it("passes live through and keeps static mode network-free", async () => {
    findMany.mockResolvedValue([]);
    const g = (await getAllProviderHealth()).find((p) => p.id === "gdelt")!;
    expect(g.state).toBe("NOT_CONFIGURED");
    expect(g.recordsRetrieved).toBe(0);
  });

  it("labels stored court cases and generated news as demo data", async () => {
    findMany.mockResolvedValue([]);
    const all = await getAllProviderHealth();
    expect(all.find((p) => p.id === "stored-court-cases")!.state).toBe("DEMO_DATA");
    expect(all.find((p) => p.id === "generated-news")!.state).toBe("DEMO_DATA");
  });

  it("respects ENABLE_ECOURTS", async () => {
    findMany.mockResolvedValue([]);
    process.env.ECOURTS_API_KEY = "k";
    // a key alone is not a connection: CONNECTED needs a recorded successful call
    expect((await getAllProviderHealth()).find((p) => p.id === "ecourtsindia")!.state).toBe("UNAVAILABLE");
    findMany.mockResolvedValue([{ provider: "ecourtsindia", ok: true, records: 3, error: null, createdAt: new Date() }]);
    expect((await getAllProviderHealth()).find((p) => p.id === "ecourtsindia")!.state).toBe("CONNECTED");
    findMany.mockResolvedValue([]);
    process.env.ENABLE_ECOURTS = "false";
    const e = (await getAllProviderHealth()).find((p) => p.id === "ecourtsindia")!;
    expect(e.enabled).toBe(false);
    expect(e.state).toBe("NOT_CONFIGURED");
  });

  it("never exposes AI keys", async () => {
    findMany.mockResolvedValue([]);
    process.env.GEMINI_API_KEY = "gem-secret-1";
    const json = JSON.stringify(await getAllProviderHealth());
    delete process.env.GEMINI_API_KEY;
    expect(json).not.toContain("gem-secret-1");
  });
});
