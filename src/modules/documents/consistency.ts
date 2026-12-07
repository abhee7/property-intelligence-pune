// src/modules/documents/consistency.ts
//
// Do the documents of one property agree with each other? Pure: takes each document's effective
// fields (extraction + reviewer corrections) and says, field by field, whether the values agree.

import { matchSurveyNumber } from "@/modules/matching/matching.algorithms";
import { matchOwnerNamePhonetic, matchVillagePhonetic } from "@/lib/text/phonetic";
import { transliterateDevanagari, hasDevanagariText } from "@/lib/text/devanagari";
import type { ExtractedFields } from "./ocr/field-extractor";

export type ConsistencyFieldName = "surveyNumber" | "ownerName" | "village" | "areaSqft" | "registrationNumber" | "documentDate";

export interface ConsistencyField {
  field: ConsistencyFieldName;
  values: { documentId: string; documentName: string; value: string | number; corrected: boolean }[];
  agree: boolean;
}

export interface ConsistencyDoc {
  id: string;
  name: string;
  /** extracted fields with corrections applied */
  fields: ExtractedFields;
  /** names of the fields a reviewer corrected */
  correctedFields: string[];
}

const AREA_TOLERANCE = 0.02;

/** Names compare in Latin script; a Marathi spelling is transliterated first (so it scores a little lower). */
function sameName(a: string, b: string, phonetic: (x: string, y: string) => number): boolean {
  const crossScript = hasDevanagariText(a) !== hasDevanagariText(b);
  const score = phonetic(transliterateDevanagari(a), transliterateDevanagari(b));
  return score >= (crossScript ? 0.7 : 0.8);
}

const normalizeId = (s: string) => transliterateDevanagari(s).toUpperCase().replace(/[^A-Z0-9]/g, "");

function sameSurvey(a: string, b: string): boolean {
  return matchSurveyNumber(transliterateDevanagari(a), transliterateDevanagari(b)) >= 0.9;
}

function sameArea(a: number, b: number): boolean {
  return Math.abs(a - b) / ((a + b) / 2) <= AREA_TOLERANCE;
}

/** A 7/12 lists every occupant; a sale deed names a seller and a buyer, and either may be the owner elsewhere. */
const ownersOf = (f: ExtractedFields): string[] => [
  ...(f.ownerNames?.length ? f.ownerNames : f.ownerName ? [f.ownerName] : []),
  ...(f.buyerName ? [f.buyerName] : []),
];

function display(field: ConsistencyFieldName, f: ExtractedFields): string | number | undefined {
  if (field === "ownerName") {
    const names = ownersOf(f);
    if (!names.length) return undefined;
    return names.length > 3 ? `${names.slice(0, 3).join(", ")} (+${names.length - 3} more)` : names.join(", ");
  }
  return f[field];
}

function agrees(field: ConsistencyFieldName, a: ExtractedFields, b: ExtractedFields): boolean {
  switch (field) {
    case "ownerName": {
      const nb = ownersOf(b);
      return ownersOf(a).some((x) => nb.some((y) => sameName(x, y, matchOwnerNamePhonetic)));
    }
    case "surveyNumber": return sameSurvey(a.surveyNumber!, b.surveyNumber!);
    case "village": return sameName(a.village!, b.village!, matchVillagePhonetic);
    case "areaSqft": return sameArea(a.areaSqft!, b.areaSqft!);
    case "registrationNumber": return normalizeId(a.registrationNumber!) === normalizeId(b.registrationNumber!);
    case "documentDate": return a.documentDate === b.documentDate;
  }
}

// Registration numbers and dates identify each document, so different documents rightly differ: not compared.
const FIELDS: ConsistencyFieldName[] = ["surveyNumber", "ownerName", "village", "areaSqft"];

/** Only fields that at least one document carries are returned; `agree` needs every pair to agree. */
export function compareDocuments(docs: ConsistencyDoc[]): ConsistencyField[] {
  const out: ConsistencyField[] = [];
  for (const field of FIELDS) {
    const having = docs.filter((d) => display(field, d.fields) !== undefined);
    if (!having.length) continue;
    const agree = having.every((a, i) => having.slice(i + 1).every((b) => agrees(field, a.fields, b.fields)));
    out.push({
      field,
      agree,
      values: having.map((d) => ({
        documentId: d.id,
        documentName: d.name,
        value: display(field, d.fields)!,
        corrected: d.correctedFields.includes(field),
      })),
    });
  }
  return out;
}
