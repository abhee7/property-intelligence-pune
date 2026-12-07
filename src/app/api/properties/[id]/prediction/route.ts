// GET  /api/properties/:id/prediction — stored ML predictions for the property
// POST /api/properties/:id/prediction — run ml/predict.py for it now, then return the fresh rows

import { NextRequest } from "next/server";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { prisma } from "@/lib/db/client";
import { listPredictions, runPredict, PredictError } from "@/modules/ml/ml.service";

interface Params { params: Promise<{ id: string }> }

const findProperty = (tenantId: string, id: string) => prisma.property.findFirst({ where: { id, tenantId, deletedAt: null }, select: { id: true } });

export async function GET(request: NextRequest, { params }: Params) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;

  try {
    if (!(await findProperty(auth.tenantId, id))) return apiError("Property not found", 404);
    return apiSuccess({ predictions: await listPredictions(auth.tenantId, id) });
  } catch (error: any) {
    return apiError(error.message || "Failed to fetch predictions", 500);
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  const auth = authenticate(request, { requiredPermission: { resource: "properties", action: "update" } });
  if (auth instanceof Response) return auth;
  const { id } = await params;

  try {
    if (!(await findProperty(auth.tenantId, id))) return apiError("Property not found", 404);

    try {
      await runPredict(id);
    } catch (err) {
      if (err instanceof PredictError) return apiError(err.message, 503);
      throw err;
    }

    const predictions = await listPredictions(auth.tenantId, id);
    await prisma.auditLog.create({
      data: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "ml.predict",
        resourceType: "property",
        resourceId: id,
        metadata: JSON.stringify({ models: predictions.map((p: any) => p.modelKind) }),
      },
    });
    return apiSuccess({ predictions });
  } catch (error: any) {
    console.error("Prediction error:", error);
    return apiError(error.message || "Failed to run prediction", 500);
  }
}
