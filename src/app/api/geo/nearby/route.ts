// GET /api/geo/nearby?propertyId=  schools, hospitals and transit within 1 km (Overpass), one located property, on click only

import { NextRequest } from "next/server";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { prisma } from "@/lib/db/client";
import { ExternalError } from "@/lib/external/http";
import { nearbyPlaces } from "@/providers/maps/overpass";

export async function GET(request: NextRequest) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;
  const propertyId = request.nextUrl.searchParams.get("propertyId");
  if (!propertyId) return apiError("propertyId is required", 400);
  try {
    const p = await prisma.property.findFirst({ where: { id: propertyId, tenantId: auth.tenantId, deletedAt: null }, select: { address: true } });
    if (!p) return apiError("Property not found", 404);
    const { latitude, longitude, geoSource } = p.address;
    if (latitude == null || longitude == null || geoSource === "synthetic") {
      return apiError("This property has no real location yet. Locate it on the map first; nearby places around an approximate point would mislead.", 409);
    }
    return apiSuccess(await nearbyPlaces(latitude, longitude));
  } catch (e: any) {
    if (e instanceof ExternalError) return apiError(e.code === "RATE_LIMITED" ? "The Overpass service is busy. Try again shortly." : e.message, e.code === "RATE_LIMITED" ? 429 : 503);
    console.error("Nearby error:", e);
    return apiError("Failed to look up nearby places", 500);
  }
}
