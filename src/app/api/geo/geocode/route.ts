// GET  /api/geo/geocode?propertyId=  read-only preview of where OpenStreetMap places this one property
// POST /api/geo/geocode {propertyId} saves that location to the property's address (properties:update)
// One property per request, only when a person asks; never autocomplete or bulk.

import { NextRequest } from "next/server";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { recordAudit } from "@/lib/audit";
import { prisma } from "@/lib/db/client";
import { ExternalError } from "@/lib/external/http";
import { geocode } from "@/providers/maps/nominatim";

async function run(tenantId: string, propertyId: string) {
  const p = await prisma.property.findFirst({
    where: { id: propertyId, tenantId, deletedAt: null },
    select: { id: true, metadata: true, address: true },
  });
  if (!p) return { error: apiError("Property not found", 404) };
  let village: string | undefined;
  try { village = JSON.parse(p.metadata || "{}").village; } catch { /* no metadata */ }
  const a = p.address;
  try {
    const result = await geocode({ line1: a.line1, locality: village, city: a.city, state: a.state, postalCode: a.postalCode });
    return { p, result };
  } catch (e) {
    if (e instanceof ExternalError) {
      const status = e.code === "RATE_LIMITED" ? 429 : 503;
      return { error: apiError(e.code === "RATE_LIMITED" ? "OpenStreetMap asked us to slow down. Try again in a minute." : e.message, status) };
    }
    throw e;
  }
}

export async function GET(request: NextRequest) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;
  const propertyId = request.nextUrl.searchParams.get("propertyId");
  if (!propertyId) return apiError("propertyId is required", 400);
  try {
    const r = await run(auth.tenantId, propertyId);
    if (r.error) return r.error;
    const a = r.p!.address;
    return apiSuccess({
      result: r.result,
      current: { latitude: a.latitude, longitude: a.longitude, geoSource: a.geoSource, geoUpdatedAt: a.geoUpdatedAt },
    });
  } catch (error: any) {
    console.error("Geocode error:", error);
    return apiError("Failed to look up the location", 500);
  }
}

export async function POST(request: NextRequest) {
  const auth = authenticate(request, { requiredPermission: { resource: "properties", action: "update" } });
  if (auth instanceof Response) return auth;
  try {
    const { propertyId } = await request.json().catch(() => ({}));
    if (!propertyId || typeof propertyId !== "string") return apiError("propertyId is required", 400);
    // looked up again server-side (a cache hit after the preview) so the client cannot post arbitrary coordinates
    const r = await run(auth.tenantId, propertyId);
    if (r.error) return r.error;
    if (!r.result) return apiError("OpenStreetMap found nothing for this address, so nothing was saved.", 404);
    const a = r.p!.address;
    const now = new Date();
    await prisma.address.update({
      where: { id: a.id },
      data: { latitude: r.result.lat, longitude: r.result.lon, geoSource: "nominatim", geoUpdatedAt: now },
    });
    await recordAudit({
      tenantId: auth.tenantId, userId: auth.userId, action: "geo.save", resourceType: "property", resourceId: propertyId,
      metadata: { from: { lat: a.latitude, lon: a.longitude, source: a.geoSource }, to: { lat: r.result.lat, lon: r.result.lon, osm: `${r.result.osmType}/${r.result.osmId}`, precision: r.result.precision } },
    }, request);
    return apiSuccess({ result: r.result, saved: { latitude: r.result.lat, longitude: r.result.lon, geoSource: "nominatim", geoUpdatedAt: now.toISOString() } });
  } catch (error: any) {
    console.error("Geocode save error:", error);
    return apiError("Failed to save the location", 500);
  }
}
