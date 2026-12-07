// GET /api/properties/:id/report — everything the Property Intelligence Report shows

import { NextRequest } from "next/server";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { prisma } from "@/lib/db/client";
import { buildReport } from "@/modules/reports/report.service";

interface Params { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, { params }: Params) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;

  try {
    const report: any = await buildReport(auth.tenantId, id);
    if (!report) return apiError("Property not found", 404);

    // Land owners can only see their own properties
    if (auth.role === "land_owner" && report.property.owner?.id !== auth.userId) {
      return apiError("You do not have access to this property", 403);
    }

    await prisma.auditLog.create({
      data: { tenantId: auth.tenantId, userId: auth.userId, action: "report.generate", resourceType: "property", resourceId: id, metadata: "{}" },
    });
    return apiSuccess(report);
  } catch (error: any) {
    console.error("Report error:", error);
    return apiError(error.message || "Failed to build report", 500);
  }
}
