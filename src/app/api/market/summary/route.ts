// GET /api/market/summary?locality=&type=  price-per-sq-ft statistics from the Kaggle listings (historical snapshot, not live)

import { NextRequest } from "next/server";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { marketSummary } from "@/providers/property-market/market.service";

export async function GET(request: NextRequest) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;
  const sp = request.nextUrl.searchParams;
  try {
    return apiSuccess(await marketSummary(auth.tenantId, { locality: sp.get("locality") || undefined, type: sp.get("type") || undefined }));
  } catch (e: any) {
    console.error("Market summary error:", e);
    return apiError("Failed to compute the market summary", 500);
  }
}
