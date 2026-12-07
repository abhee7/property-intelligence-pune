// GET /api/properties/:id/document-consistency — do this property's documents agree with each other?

import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/client";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { compareDocuments } from "@/modules/documents/consistency";
import { effectiveFields, parseCorrections } from "@/modules/documents/review";

interface RouteParams { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, { params }: RouteParams) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;

  try {
    const property = await prisma.property.findFirst({ where: { id, tenantId: auth.tenantId, deletedAt: null }, select: { id: true } });
    if (!property) return apiError("Property not found", 404);

    const [documents, mandatoryTypes] = await Promise.all([
      prisma.document.findMany({
        where: { propertyId: id, deletedAt: null },
        select: { id: true, originalName: true, documentTypeId: true, extractedData: true, correctedData: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.documentType.findMany({ where: { isMandatory: true }, orderBy: { name: "asc" } }),
    ]);

    const docs = documents.map((d: any) => {
      let extracted = {};
      try {
        extracted = JSON.parse(d.extractedData || "{}").fields ?? {};
      } catch {}
      const corrected = parseCorrections(d.correctedData);
      return { id: d.id, name: d.originalName, fields: effectiveFields(extracted, corrected), correctedFields: Object.keys(corrected) };
    });

    const have = new Set(documents.map((d: any) => d.documentTypeId));
    return apiSuccess({
      fields: compareDocuments(docs),
      missing: mandatoryTypes.filter((t: any) => !have.has(t.id)).map((t: any) => t.name),
    });
  } catch (error: any) {
    return apiError(error.message || "Failed to compare documents", 500);
  }
}
