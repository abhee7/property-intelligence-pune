// GET /api/market/comparables?propertyId=  dataset comparables and a statistical anomaly check (historical snapshot, not live)

import { NextRequest } from "next/server";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { propertyComparables } from "@/providers/property-market/market.service";

export async function GET(request: NextRequest) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;
  const propertyId = request.nextUrl.searchParams.get("propertyId");
  if (!propertyId) return apiError("propertyId is required", 400);
  try {
    const data = await propertyComparables(auth.tenantId, propertyId);
    return data ? apiSuccess(data) : apiError("Property not found", 404);
  } catch (e: any) {
    console.error("Comparables error:", e);
    return apiError("Failed to compute comparables", 500);
  }
}
