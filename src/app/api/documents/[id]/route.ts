// src/app/api/documents/[id]/route.ts

import { NextRequest } from "next/server";
import { recordAudit } from "@/lib/audit";
import { authenticate, apiSuccess, apiError } from "@/lib/auth/middleware";
import { z } from "zod";
import { getDocumentById, deleteDocument, triggerOcr, reviewDocument } from "@/modules/documents/document.service";
import { CORRECTABLE_FIELDS } from "@/modules/documents/review";

const reviewSchema = z
  .object({
    corrections: z.object(Object.fromEntries(CORRECTABLE_FIELDS.map((f) => [f, z.union([z.string().max(300), z.number()]).optional()]))).strict().optional(),
    confirm: z.literal(true).optional(),
  })
  .refine((b) => b.corrections || b.confirm, { message: "Send corrections or confirm: true" });

interface RouteParams { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, { params }: RouteParams) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;

  try {
    const document = await getDocumentById(auth.tenantId, id);
    if (!document) return apiError("Document not found", 404);
    return apiSuccess({ document });
  } catch (error: any) {
    return apiError(error.message || "Failed to fetch document", 500);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const auth = authenticate(request, {
    requiredPermission: { resource: "documents", action: "delete" },
  });
  if (auth instanceof Response) return auth;
  const { id } = await params;

  try {
    await deleteDocument(auth.tenantId, id);
    await recordAudit({ tenantId: auth.tenantId, userId: auth.userId, action: "document.delete", resourceType: "document", resourceId: id }, request);
    return apiSuccess({ message: "Document deleted" });
  } catch (error: any) {
    if (error.message === "Document not found") return apiError(error.message, 404);
    return apiError(error.message || "Failed to delete document", 500);
  }
}

// PATCH /api/documents/:id — trigger OCR ({ action: "trigger_ocr" }) or save a human review ({ corrections?, confirm? })
export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const auth = authenticate(request);
  if (auth instanceof Response) return auth;
  const { id } = await params;

  try {
    const body = await request.json();
    if (body.action === "trigger_ocr") {
      await triggerOcr(auth.tenantId, id);
      return apiSuccess({ message: "OCR processing started" });
    }
    if (body.action === undefined) {
      const writer = authenticate(request, { requiredPermission: { resource: "properties", action: "update" } });
      if (writer instanceof Response) return writer;
      const parsed = reviewSchema.safeParse(body);
      if (!parsed.success) return apiError(parsed.error.errors[0].message, 400);
      const document = await reviewDocument(auth.tenantId, auth.userId, id, parsed.data as any);
      await recordAudit({
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "document.review",
        resourceType: "document",
        resourceId: id,
        metadata: { corrected: Object.keys(parsed.data.corrections ?? {}), confirm: !!parsed.data.confirm, reviewStatus: document.reviewStatus },
      }, request);
      return apiSuccess({ document });
    }
    return apiError("Unknown action", 400);
  } catch (error: any) {
    if (error.message === "Document not found") return apiError(error.message, 404);
    if (error.message?.includes("must be a positive number")) return apiError(error.message, 400);
    if (error.message?.includes("not been read")) return apiError(error.message, 409);
    // e.g. "OCR is already running…" / "doesn't need OCR" are user-facing, not server faults
    return apiError(error.message || "Action failed", error.message?.includes("OCR") ? 409 : 500);
  }
}
