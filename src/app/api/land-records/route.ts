// GET /api/land-records — properties of this tenant that have land documents, with a summary each.

import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/client";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { assembleLandRecords, summarize } from "@/providers/land-records/assemble";

export async function GET(request: NextRequest) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;

  try {
    const rows = await prisma.document.findMany({
      where: { deletedAt: null, property: { tenantId: auth.tenantId, deletedAt: null } },
      select: {
        id: true, originalName: true, extractedData: true, correctedData: true, reviewStatus: true,
        documentType: { select: { slug: true, name: true } },
        property: { select: { id: true, title: true, surveyNumber: true, address: { select: { city: true, district: true } } } },
      },
      orderBy: { createdAt: "asc" },
      take: 2000,
    });

    const byProperty = new Map<string, { property: any; rows: any[] }>();
    for (const r of rows) {
      const e = byProperty.get(r.property.id) ?? { property: r.property, rows: [] };
      e.rows.push(r);
      byProperty.set(r.property.id, e);
    }
    const properties = [...byProperty.values()]
      .map((e) => ({ ...e.property, summary: summarize(assembleLandRecords(e.rows)) }))
      .filter((p) => p.summary.documents > 0)
      .sort((a, b) => b.summary.discrepancies - a.summary.discrepancies || a.title.localeCompare(b.title));

    return apiSuccess({ properties });
  } catch (error: any) {
    return apiError(error.message || "Failed to load land records", 500);
  }
}
