// GET /api/ml/models — metrics of the trained models (a kind that isn't trained yet is absent)

import { NextRequest } from "next/server";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { readModelMetrics, readEda } from "@/modules/ml/ml.service";

export async function GET(request: NextRequest) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;

  try {
    return apiSuccess({ models: await readModelMetrics(), eda: await readEda() });
  } catch (error: any) {
    return apiError(error.message || "Failed to read model metrics", 500);
  }
}
