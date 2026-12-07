// GET /api/properties/:id/ownership — ownership timeline built from the owner on record, documents and conflicts

import { NextRequest } from "next/server";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { getOwnershipEvents } from "@/modules/ownership/ownership.service";

interface Params { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, { params }: Params) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;

  try {
    const events = await getOwnershipEvents(auth.tenantId, id);
    if (!events) return apiError("Property not found", 404);
    return apiSuccess({ events });
  } catch (error: any) {
    return apiError(error.message || "Failed to build ownership timeline", 500);
  }
}
