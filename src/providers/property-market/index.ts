import "server-only";
import type { ProviderCheck } from "@/lib/providers/health";
import { prisma } from "@/lib/db/client";
import { CAVEAT } from "./market.stats";

export const checks: ProviderCheck[] = [
  {
    id: "kaggle-market",
    async check() {
      let rows = 0;
      try { rows = (await prisma.property.count({ where: { deletedAt: null, metadata: { contains: "kaggle:" } } })) || 0; } catch { /* database unavailable */ }
      return {
        id: "kaggle-market", name: "Pune listings dataset (Kaggle)", category: "property-market", local: true,
        state: rows > 0 ? "CONNECTED" : "NOT_CONFIGURED", enabled: true, configured: rows > 0, lastError: null,
        docsUrl: "https://www.kaggle.com/datasets/shubham001official/pune-real-estate-listings-dataset", costNote: "Free (bundled dataset, no network)",
        notes: `${rows.toLocaleString()} listings loaded. ${CAVEAT}`,
      };
    },
  },
];
