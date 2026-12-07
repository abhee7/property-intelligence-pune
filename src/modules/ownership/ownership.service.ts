// src/modules/ownership/ownership.service.ts
//
// Ownership timeline built only from data that exists: the owner on record, names read from
// sale deeds and 7/12 extracts, and ownership-conflict matches. Nothing is invented.

import { prisma } from "@/lib/db/client";

export interface OwnershipEvent {
  date: string | null;
  kind: "record_owner" | "sale_deed" | "seven_twelve" | "ownership_conflict";
  from?: string;
  to?: string;
  names?: string[];
  source: string;
  sourceId?: string;
  verified: boolean;
}

export interface OwnershipDoc {
  id: string;
  name: string;
  typeSlug: string;
  uploadedAt: Date;
  reviewStatus: string; // unreviewed | confirmed | corrected
  fields: Record<string, any>; // extracted fields with reviewer corrections applied
  ownerCheck: string | null; // verification status of the owner-name check, if any
}

export interface OwnershipInput {
  recordOwner: string | null;
  documents: OwnershipDoc[];
  conflicts: { id: string; status: string; createdAt: Date; names: string[] }[];
}

const isSevenTwelve = (slug: string) => /7-12|712/.test(slug);
const isTitleDoc = (slug: string) => isSevenTwelve(slug) || /title/.test(slug);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

/** Pure: assembles and date-sorts the events (undated ones last). */
export function buildOwnershipEvents(input: OwnershipInput): OwnershipEvent[] {
  const events: OwnershipEvent[] = [];

  if (input.recordOwner) {
    const confirmed = input.documents.some((d) => isTitleDoc(d.typeSlug) && d.ownerCheck === "match");
    events.push({ date: null, kind: "record_owner", to: input.recordOwner, source: "Owner on the property record", verified: confirmed });
  }

  for (const d of input.documents) {
    const reviewed = d.reviewStatus === "confirmed" || d.reviewStatus === "corrected";
    const date = text(d.fields.documentDate) ?? iso(d.uploadedAt);
    if (d.typeSlug === "sale-deed") {
      const from = text(d.fields.ownerName);
      const to = text(d.fields.buyerName);
      if (from || to) events.push({ date: text(d.fields.documentDate) ?? null, kind: "sale_deed", from, to, source: d.name, sourceId: d.id, verified: reviewed });
    } else if (isSevenTwelve(d.typeSlug)) {
      const names = Array.isArray(d.fields.ownerNames) ? d.fields.ownerNames.filter((n: unknown) => !!text(n)) : text(d.fields.ownerName) ? [d.fields.ownerName] : [];
      if (names.length) events.push({ date, kind: "seven_twelve", names, source: d.name, sourceId: d.id, verified: reviewed });
    }
  }

  for (const c of input.conflicts) {
    events.push({ date: iso(c.createdAt), kind: "ownership_conflict", names: c.names, source: "Property matching", sourceId: c.id, verified: c.status === "confirmed" });
  }

  return events
    .map((e, i) => ({ e, i }))
    .sort((a, b) => (a.e.date === b.e.date ? a.i - b.i : a.e.date === null ? 1 : b.e.date === null ? -1 : a.e.date < b.e.date ? -1 : 1))
    .map(({ e }) => e);
}

const parse = (s: string | null | undefined): Record<string, any> => {
  try {
    return JSON.parse(s || "{}") ?? {};
  } catch {
    return {};
  }
};
const fullName = (u: { firstName: string; lastName: string } | null | undefined) => (u ? `${u.firstName} ${u.lastName}` : null);

/** Returns null when the property doesn't exist for this tenant. */
export async function getOwnershipEvents(tenantId: string, propertyId: string): Promise<OwnershipEvent[] | null> {
  const property = await prisma.property.findFirst({
    where: { id: propertyId, tenantId, deletedAt: null },
    select: {
      owner: { select: { firstName: true, lastName: true } },
      documents: {
        where: { deletedAt: null },
        select: { id: true, originalName: true, createdAt: true, extractedData: true, correctedData: true, reviewStatus: true, documentType: { select: { slug: true } } },
      },
    },
  });
  if (!property) return null;

  const matches = await prisma.propertyMatch.findMany({
    where: {
      tenantId,
      matchType: "conflict",
      status: { not: "dismissed" },
      OR: [{ propertyAId: propertyId }, { propertyBId: propertyId }],
      propertyA: { deletedAt: null },
      propertyB: { deletedAt: null },
    },
    select: {
      id: true, status: true, createdAt: true, propertyAId: true,
      propertyA: { select: { owner: { select: { firstName: true, lastName: true } } } },
      propertyB: { select: { owner: { select: { firstName: true, lastName: true } } } },
    },
  });

  return buildOwnershipEvents({
    recordOwner: fullName(property.owner),
    documents: property.documents.map((d: any) => {
      const extracted = parse(d.extractedData);
      return {
        id: d.id,
        name: d.originalName,
        typeSlug: d.documentType.slug,
        uploadedAt: d.createdAt,
        reviewStatus: d.reviewStatus,
        fields: { ...(extracted.fields ?? {}), ...parse(d.correctedData) },
        ownerCheck: extracted.verification?.checks?.find((c: any) => c.field === "ownerName")?.status ?? null,
      };
    }),
    conflicts: matches.map((m: any) => ({
      id: m.id,
      status: m.status,
      createdAt: m.createdAt,
      names: [fullName(m.propertyA.owner), fullName(m.propertyB.owner)].filter((n): n is string => !!n),
    })),
  });
}
