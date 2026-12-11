// src/modules/reports/report.service.ts
//
// Assembles the Property Intelligence Report from the existing services.

import { prisma } from "@/lib/db/client";
import { getPropertyById } from "@/modules/properties/property.service";
import { getPropertyRisk } from "@/modules/risk/risk.service";
import { listPredictions } from "@/modules/ml/ml.service";
import { compareDocuments } from "@/modules/documents/consistency";
import { getOwnershipEvents } from "@/modules/ownership/ownership.service";
import { propertyComparables } from "@/providers/property-market/market.service";
import { OFFICIAL_RECORDS } from "@/providers/land-records/assemble";

const REAL_COURT_MARKER = "source eCourtsIndia";

export interface DataNotesInput {
  courtDescriptions: (string | null | undefined)[];
  newsCount: number;
  documentCount: number;
  predictionKinds: string[];
  geoSource?: string | null;
  hasMarket?: boolean;
}

/** Says plainly which parts of the report are synthetic, real, or machine-read. */
export function buildDataNotes(i: DataNotesInput): string[] {
  const notes: string[] = [];

  const real = i.courtDescriptions.filter((d) => d?.includes(REAL_COURT_MARKER)).length;
  const total = i.courtDescriptions.length;
  if (!total) notes.push("No court cases are linked to this property.");
  else if (real === total) notes.push("Court cases were fetched from eCourtsIndia.");
  else notes.push(`${total - real} of ${total} court case${total > 1 ? "s are" : " is"} generated sample data, not a real court record${real ? `; ${real} came from eCourtsIndia` : ""}.`);

  if (i.newsCount) notes.push("News mentions are generated sample articles, not real press coverage.");
  notes.push(i.documentCount ? "Documents come from uploads; extracted fields are machine-read and only confirmed where a reviewer has confirmed or corrected them." : "No documents have been uploaded.");

  if (i.predictionKinds.includes("price_tier")) notes.push("The price-tier model is trained on real Kaggle property prices.");
  if (i.geoSource === "nominatim") notes.push("The map location was looked up in OpenStreetMap (Nominatim) and may be approximate to the locality.");
  else if (i.geoSource) notes.push("The map location is approximate (synthetic), not a surveyed position.");
  if (i.hasMarket) notes.push("Market comparisons use a historical Kaggle listing snapshot of asking prices, not verified or live market prices.");
  notes.push("Land facts come from uploaded documents only; Mahabhumi offers no public API, so nothing was checked against the official land record.");
  if (i.predictionKinds.includes("rule_surrogate")) notes.push("The rule-surrogate model copies the rule-based risk engine; it is a demonstration, not a prediction of real-world risk.");
  return notes;
}

const parse = (s: string | null | undefined, fallback: any) => {
  try {
    return JSON.parse(s || "") ?? fallback;
  } catch {
    return fallback;
  }
};

/** Returns null when the property doesn't exist for this tenant. */
export async function buildReport(tenantId: string, propertyId: string) {
  const detail: any = await getPropertyById(tenantId, propertyId);
  if (!detail) return null;
  const { documents: _docs, matches, riskScore: _risk, ...property } = detail;

  const [risk, docRows, links, mentions, predictions, ownership, mandatoryTypes, market] = await Promise.all([
    getPropertyRisk(tenantId, propertyId),
    prisma.document.findMany({
      where: { propertyId, deletedAt: null, property: { tenantId } },
      orderBy: { createdAt: "asc" },
      select: {
        id: true, originalName: true, ocrStatus: true, extractedData: true, correctedData: true,
        reviewStatus: true, reviewedAt: true, createdAt: true, documentType: { select: { name: true, slug: true } },
      },
    }),
    prisma.courtCasePropertyLink.findMany({
      where: { propertyId, property: { tenantId } },
      include: { courtCase: { select: { id: true, caseNumber: true, courtName: true, caseStatus: true, title: true, description: true, filingDate: true, nextHearingDate: true } } },
    }),
    prisma.newspaperPropertyMention.findMany({
      where: { propertyId, tenantId },
      include: { article: { select: { headline: true, publishedAt: true, url: true } } },
    }),
    listPredictions(tenantId, propertyId),
    getOwnershipEvents(tenantId, propertyId),
    prisma.documentType.findMany({ where: { isMandatory: true }, orderBy: { name: "asc" }, select: { name: true, slug: true } }),
    propertyComparables(tenantId, propertyId).catch(() => null),
  ]);

  const documents = docRows.map((d: any) => {
    const extracted = parse(d.extractedData, {});
    const corrected = parse(d.correctedData, {});
    return {
      id: d.id,
      name: d.originalName,
      type: d.documentType.name,
      typeSlug: d.documentType.slug,
      uploadedAt: d.createdAt,
      ocrStatus: d.ocrStatus,
      verification: extracted.verification ?? null,
      fields: { ...(extracted.fields ?? {}), ...corrected },
      correctedFields: Object.keys(corrected),
      reviewStatus: d.reviewStatus,
      reviewedAt: d.reviewedAt,
    };
  });

  const courtCases = links.map((l: any) => ({
    linkType: l.linkType,
    impactScore: l.impactScore,
    synthetic: !l.courtCase.description?.includes(REAL_COURT_MARKER),
    ...l.courtCase,
    description: undefined,
  }));

  return {
    generatedAt: new Date().toISOString(),
    property,
    risk,
    documents,
    consistency: {
      fields: compareDocuments(documents.map((d: any) => ({ id: d.id, name: d.name, fields: d.fields, correctedFields: d.correctedFields }))),
      missing: mandatoryTypes.filter((t: any) => !documents.some((d: any) => d.typeSlug === t.slug)).map((t: any) => t.name),
    },
    ownership: ownership ?? [],
    courtCases,
    news: mentions.map((m: any) => ({ sentiment: m.sentiment, relevanceScore: m.relevanceScore, excerpt: m.matchedExcerpt, ...m.article })),
    matches,
    predictions,
    location: {
      latitude: property.address?.latitude ?? null,
      longitude: property.address?.longitude ?? null,
      source: property.address?.geoSource ?? null,
      updatedAt: property.address?.geoUpdatedAt ?? null,
    },
    market: market?.stats ? { caveat: market.caveat, stats: market.stats, anomaly: market.anomaly, scope: market.scope, note: market.note, mlView: market.mlView } : null,
    officialLandRecords: OFFICIAL_RECORDS,
    dataNotes: buildDataNotes({
      geoSource: property.address?.geoSource ?? null,
      hasMarket: !!market?.stats,
      courtDescriptions: links.map((l: any) => l.courtCase.description),
      newsCount: mentions.length,
      documentCount: documents.length,
      predictionKinds: predictions.map((p: any) => p.modelKind),
    }),
  };
}
