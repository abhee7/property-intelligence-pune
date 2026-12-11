// GET /api/properties/:id/news/live — live news for a property's locality, project and developer (never owner names)
import { NextRequest } from "next/server";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { prisma } from "@/lib/db/client";
import { propertyTerms } from "@/providers/news/property-query";
import { searchNews } from "@/providers/news/search";

interface Params { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, { params }: Params) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;

  const property = await prisma.property.findFirst({
    where: { id, tenantId: auth.tenantId, deletedAt: null },
    select: { metadata: true, address: { select: { line1: true, line2: true, city: true } } },
  });
  if (!property) return apiError("Property not found", 404);

  const { query, terms } = propertyTerms(property.address, property.metadata);
  const r = await searchNews({ query, topic: "property", source: "all" });
  if (r.allFailed) return apiError("Live news is unavailable right now.", 502);
  return apiSuccess({ ...r, query, termsUsed: terms, note: "Built from locality, project and developer only; owner and occupant names are never searched." });
}
