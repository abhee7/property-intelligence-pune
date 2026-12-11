// GET /api/properties/:id/land-records — land facts read from this property's uploaded documents.

import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/client";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { assembleLandRecords } from "@/providers/land-records/assemble";

interface RouteParams { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, { params }: RouteParams) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;

  try {
    const property = await prisma.property.findFirst({
      where: { id, tenantId: auth.tenantId, deletedAt: null },
      select: { id: true, title: true, surveyNumber: true, address: { select: { city: true, district: true } } },
    });
    if (!property) return apiError("Property not found", 404);

    const rows = await prisma.document.findMany({
      where: { propertyId: id, deletedAt: null },
      select: { id: true, originalName: true, extractedData: true, correctedData: true, reviewStatus: true, documentType: { select: { slug: true, name: true } } },
      orderBy: { createdAt: "asc" },
    });
    return apiSuccess({ property, ...assembleLandRecords(rows) });
  } catch (error: any) {
    return apiError(error.message || "Failed to load land records", 500);
  }
}
