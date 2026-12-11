// GET /api/geo/points  coordinates and their source for every property of the tenant (no outside call)

import { NextRequest } from "next/server";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { prisma } from "@/lib/db/client";

export async function GET(request: NextRequest) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;
  try {
    const rows = await prisma.property.findMany({
      where: { tenantId: auth.tenantId, deletedAt: null, ...(auth.role === "land_owner" ? { ownerId: auth.userId } : {}) },
      select: { id: true, address: { select: { latitude: true, longitude: true, geoSource: true, geoUpdatedAt: true } } },
    });
    return apiSuccess({ points: rows.map((r: any) => ({ id: r.id, ...r.address })) });
  } catch {
    return apiError("Failed to load map points", 500);
  }
}
