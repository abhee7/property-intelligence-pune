import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const findFirst = vi.hoisted(() => vi.fn());
const create = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db/client", () => ({ prisma: { providerRun: { findFirst, create } } }));

import { checks } from "@/providers/courts";
import { COURT_SOURCES } from "@/providers/courts/sources";
import { searchCases } from "@/modules/court/ecourts.client";

const get = (id: string) => checks.find((c) => c.id === id)!;
beforeEach(() => { findFirst.mockReset(); create.mockReset(); });
afterEach(() => { delete process.env.ECOURTS_API_KEY; delete process.env.ENABLE_ECOURTS; vi.unstubAllGlobals(); });

describe("court checks", () => {
  it("official portal needs an access request; NJDG is aggregate only; ecourtsindia is left to health.ts", async () => {
    expect((await get("ecourts-official").check({ live: true })).state).toBe("ACCESS_REQUEST_REQUIRED");
    const n = await get("njdg").check({ live: true });
    expect(n.state).toBe("UNAVAILABLE");
    expect(n.notes).toMatch(/aggregate/i);
  });
  it("does not define a second ecourtsindia check", () => expect(checks.map((c) => c.id)).toEqual(["ecourts-official", "njdg"]));
  it("lists three sources as plain data", () => expect(COURT_SOURCES.map((s) => s.id)).toEqual(["ecourts-official", "njdg", "ecourtsindia"]));
});

describe("eCourtsIndia client", () => {
  it("records a ProviderRun for a real call", async () => {
    process.env.ECOURTS_API_KEY = "k";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: { results: [{ cnr: "ABCD123456789012" }] } }) }));
    await searchCases({ query: "x" });
    expect(create).toHaveBeenCalledWith({ data: expect.objectContaining({ provider: "ecourtsindia", ok: true, records: 1 }) });
  });
  it("records a failed run for a rejected key", async () => {
    process.env.ECOURTS_API_KEY = "k";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    await expect(searchCases({ query: "x" })).rejects.toThrow();
    expect(create).toHaveBeenCalledWith({ data: expect.objectContaining({ ok: false }) });
  });
});
