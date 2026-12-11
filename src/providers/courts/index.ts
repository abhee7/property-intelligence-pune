import type { ProviderCheck, ProviderCheckResult } from "@/lib/providers/health";
import { COURT_SOURCES } from "./sources";

const src = (id: string) => COURT_SOURCES.find((s) => s.id === id)!;

export const checks: ProviderCheck[] = [
  {
    id: "ecourts-official",
    async check(): Promise<ProviderCheckResult> {
      const s = src("ecourts-official");
      return {
        id: s.id, name: s.name, category: "courts", state: "ACCESS_REQUEST_REQUIRED", enabled: true, configured: false, lastError: null,
        docsUrl: s.docsUrl, costNote: "Free", notes: "Public case status needs a captcha for every search and there is no public API. Not called by this app.",
      };
    },
  },
  {
    id: "njdg",
    async check(): Promise<ProviderCheckResult> {
      const s = src("njdg");
      return {
        id: s.id, name: s.name, category: "courts", state: "UNAVAILABLE", enabled: true, configured: false, lastError: null,
        docsUrl: s.docsUrl, costNote: "Free", notes: "Aggregate statistics only. It cannot identify disputes on a single property, so no per-property data is available.",
      };
    },
  },
];
