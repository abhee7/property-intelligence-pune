// Land facts for one property, derived only from its uploaded documents. Pure: the routes load rows.
// Reuses the review layer (effectiveFields) and cross-document comparison (compareDocuments).

import { compareDocuments, type ConsistencyField } from "@/modules/documents/consistency";
import { effectiveFields, parseCorrections } from "@/modules/documents/review";
import type { ExtractedFields } from "@/modules/documents/ocr/field-extractor";
import { MAHABHUMI_ACCESS_URL } from "./index";

export type LandDocKind = "7/12" | "8A" | "Property card" | "Mutation";
export type FieldSource = "ocr" | "reviewer";

export interface Sourced<T> { value: T; source: FieldSource }

export interface LandDocRow {
  id: string;
  originalName: string;
  extractedData: string | null;
  correctedData: string | null;
  reviewStatus: string;
  documentType: { slug: string; name: string };
}

export interface LandDocument {
  id: string;
  name: string;
  kind: LandDocKind;
  reviewStatus: string;
  surveyNumber?: Sourced<string>;
  village?: Sourced<string>;
  taluka?: Sourced<string>;
  district?: Sourced<string>;
  areaSqft?: Sourced<number>;
  holders?: Sourced<string[]>;
  khateNumbers?: Sourced<string[]>;
  verification: { overall: string; problems: { label: string; status: string; extracted: string | number | null; recorded: string | number | null }[] } | null;
}

export const OFFICIAL_RECORDS = {
  state: "ACCESS_REQUEST_REQUIRED" as const,
  note: "Mahabhumi has no public API. These facts were read from documents uploaded here; nothing was checked against the official record.",
  accessUrl: MAHABHUMI_ACCESS_URL,
};

/** Which land document a row is, from its document type (slug or name), or null for deeds, receipts, photos. */
export function landKind(type: { slug: string; name: string }): LandDocKind | null {
  const s = `${type.slug} ${type.name}`.toLowerCase();
  if (/7[-/ ]?12|satbara|seven/.test(s)) return "7/12";
  if (/\b8[-/ ]?a\b|8a/.test(s)) return "8A";
  if (/property[- ]card|city[- ]survey/.test(s)) return "Property card";
  if (/mutation|ferfar/.test(s)) return "Mutation";
  return null;
}

function parse(raw: string | null | undefined): any {
  try { return JSON.parse(raw || "{}"); } catch { return {}; }
}

export function buildLandDocument(row: LandDocRow, kind: LandDocKind): { doc: LandDocument; fields: ExtractedFields; correctedFields: string[] } {
  const stored = parse(row.extractedData);
  const corrected = parseCorrections(row.correctedData);
  const correctedFields = Object.keys(corrected);
  const fields = effectiveFields(stored.fields ?? {}, corrected);
  const confirmed = row.reviewStatus === "confirmed";
  const src = (...names: string[]): FieldSource => (confirmed || names.some((n) => correctedFields.includes(n)) ? "reviewer" : "ocr");

  const doc: LandDocument = { id: row.id, name: row.originalName, kind, reviewStatus: row.reviewStatus, verification: null };
  if (fields.surveyNumber) doc.surveyNumber = { value: fields.surveyNumber, source: src("surveyNumber") };
  if (fields.village) doc.village = { value: fields.village, source: src("village") };
  if (fields.taluka) doc.taluka = { value: fields.taluka, source: src("taluka") };
  if (fields.district) doc.district = { value: fields.district, source: src("district") };
  if (fields.areaSqft) doc.areaSqft = { value: fields.areaSqft, source: src("areaSqft") };
  const holders = fields.ownerNames?.length ? fields.ownerNames : fields.ownerName ? [fields.ownerName] : [];
  if (holders.length) doc.holders = { value: holders, source: src("ownerName") };
  if (fields.khateNumbers?.length) doc.khateNumbers = { value: fields.khateNumbers, source: src() };

  const v = stored.verification;
  if (v?.checks) {
    doc.verification = {
      overall: v.overall,
      problems: v.checks
        .filter((c: any) => c.status === "mismatch" || c.status === "partial")
        .map((c: any) => ({ label: c.label, status: c.status, extracted: c.extracted, recorded: c.recorded })),
    };
  }
  return { doc, fields, correctedFields };
}

export interface PropertyLandRecords {
  documents: LandDocument[];
  consistency: ConsistencyField[];
  missing: LandDocKind[];
  officialRecords: typeof OFFICIAL_RECORDS;
}

export function assembleLandRecords(rows: LandDocRow[]): PropertyLandRecords {
  const built = rows.flatMap((r) => {
    const kind = landKind(r.documentType);
    return kind ? [buildLandDocument(r, kind)] : [];
  });
  const have = new Set(built.map((b) => b.doc.kind));
  return {
    documents: built.map((b) => b.doc),
    consistency: compareDocuments(built.map((b) => ({ id: b.doc.id, name: b.doc.name, fields: b.fields, correctedFields: b.correctedFields }))),
    missing: (["8A", "Property card"] as LandDocKind[]).filter((k) => !have.has(k)),
    officialRecords: OFFICIAL_RECORDS,
  };
}

export interface LandSummary {
  documents: number;
  reviewed: number;
  discrepancies: number;
  missing: LandDocKind[];
}

export function summarize(r: PropertyLandRecords): LandSummary {
  return {
    documents: r.documents.length,
    reviewed: r.documents.filter((d) => d.reviewStatus !== "unreviewed").length,
    discrepancies:
      r.documents.filter((d) => d.verification?.overall === "discrepancies").length + r.consistency.filter((c) => !c.agree).length,
    missing: r.missing,
  };
}
