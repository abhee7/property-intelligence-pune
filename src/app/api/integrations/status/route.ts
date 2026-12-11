// GET /api/integrations/status — health of every external data provider (?live=1 also runs the free live checks)

import { NextRequest } from "next/server";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { getAllProviderHealth } from "@/lib/providers/health";

export async function GET(request: NextRequest) {
  const auth = authenticate(request, { requiredRole: "agency_admin" });
  if (auth instanceof Response) return auth;

  try {
    const live = request.nextUrl.searchParams.get("live") === "1";
    const providers = await getAllProviderHealth({ live });
    return apiSuccess({ providers, checkedAt: new Date().toISOString() });
  } catch (error: any) {
    return apiError(error.message || "Failed to read provider status", 500);
  }
}
