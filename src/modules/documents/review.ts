// src/modules/documents/review.ts
//
// Pure rules for human review. A reviewer's corrections live beside the OCR output
// (Document.correctedData) and are layered on top of it; extractedData is never rewritten.

import type { ExtractedFields } from "./ocr/field-extractor";

export const CORRECTABLE_FIELDS = [
  "surveyNumber", "ownerName", "village", "taluka", "district",
  "areaSqft", "registrationNumber", "documentDate", "buyerName", "amount",
] as const;
export type CorrectableField = (typeof CORRECTABLE_FIELDS)[number];
export type Corrections = Partial<Record<CorrectableField, string | number>>;

const NUMERIC_FIELDS: CorrectableField[] = ["areaSqft", "amount"];

/** One typed value from the reviewer → what gets stored; null means "remove this correction". */
export function normalizeCorrection(field: CorrectableField, raw: string | number): string | number | null {
  if (typeof raw === "string" && raw.trim() === "") return null;
  if (NUMERIC_FIELDS.includes(field)) {
    const n = typeof raw === "number" ? raw : parseFloat(raw.replace(/,/g, ""));
    if (!Number.isFinite(n) || n <= 0) throw new Error(`${field} must be a positive number`);
    return n;
  }
  return String(raw).replace(/\s+/g, " ").trim();
}

/** New corrections win over stored ones; an empty value removes the stored correction. */
export function mergeCorrections(existing: Corrections, incoming: Corrections): Corrections {
  const out: Corrections = { ...existing };
  for (const [field, raw] of Object.entries(incoming) as [CorrectableField, string | number][]) {
    const v = normalizeCorrection(field, raw);
    if (v === null) delete out[field];
    else out[field] = v;
  }
  return out;
}

/** Extracted fields with the reviewer's corrections on top. A corrected owner replaces the occupant list. */
export function effectiveFields(extracted: ExtractedFields, corrected: Corrections): ExtractedFields {
  const fields: ExtractedFields = { ...extracted, ...(corrected as ExtractedFields) };
  if (typeof corrected.ownerName === "string") fields.ownerNames = [corrected.ownerName];
  return fields;
}

/** The corrections stored on a document, tolerant of a missing or malformed column. */
export function parseCorrections(raw: string | null | undefined): Corrections {
  try {
    const parsed = JSON.parse(raw || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}
