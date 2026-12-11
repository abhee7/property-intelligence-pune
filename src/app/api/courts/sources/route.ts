// GET /api/courts/sources — what each court data source can and cannot do. Plain data, no network calls.
import { NextRequest } from "next/server";
import { authenticate, apiSuccess } from "@/lib/auth/middleware";
import { COURT_SOURCES } from "@/providers/courts/sources";

export async function GET(request: NextRequest) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;
  return apiSuccess({ sources: COURT_SOURCES });
}
