// Human review rules, cross-document consistency and the Indian registration/date formats.
// All names, numbers and places are invented.

import { describe, it, expect } from "vitest";
import { compareDocuments, type ConsistencyDoc } from "@/modules/documents/consistency";
import { effectiveFields, mergeCorrections, parseCorrections } from "@/modules/documents/review";
import { extractDate, extractFields, extractRegistrationNumber } from "@/modules/documents/ocr/field-extractor";
import { verifyAgainstProperty } from "@/modules/documents/ocr/verification";

const doc = (id: string, fields: ConsistencyDoc["fields"], correctedFields: string[] = []): ConsistencyDoc => ({ id, name: `${id}.pdf`, fields, correctedFields });
const byField = (r: ReturnType<typeof compareDocuments>, f: string) => r.find((x) => x.field === f)!;

describe("compareDocuments", () => {
  it("agrees when survey numbers differ only in spacing or Devanagari digits", () => {
    const r = compareDocuments([doc("a", { surveyNumber: "233/12" }), doc("b", { surveyNumber: "२३३ / १२" })]);
    expect(byField(r, "surveyNumber").agree).toBe(true);
  });

  it("disagrees on different survey numbers", () => {
    const r = compareDocuments([doc("a", { surveyNumber: "233/12" }), doc("b", { surveyNumber: "233/13" })]);
    expect(byField(r, "surveyNumber").agree).toBe(false);
  });

  it("matches a Marathi and an English spelling of the same owner", () => {
    const r = compareDocuments([doc("a", { ownerName: "रमेश पाटील" }), doc("b", { ownerName: "Ramesh Patil" })]);
    expect(byField(r, "ownerName").agree).toBe(true);
  });

  it("flags different owners", () => {
    const r = compareDocuments([doc("a", { ownerName: "Ramesh Patil" }), doc("b", { ownerName: "Sunita Deshmukh" })]);
    expect(byField(r, "ownerName").agree).toBe(false);
  });

  it("treats any occupant on a 7/12 as the owner", () => {
    const sevenTwelve = doc("a", { ownerName: "Anil Jadhav", ownerNames: ["Anil Jadhav", "Ramesh Patil", "Savita Patil"] });
    const r = compareDocuments([sevenTwelve, doc("b", { ownerName: "Ramesh Patil" })]);
    expect(byField(r, "ownerName").agree).toBe(true);
  });

  it("allows 2% area difference but not more", () => {
    expect(byField(compareDocuments([doc("a", { areaSqft: 2000 }), doc("b", { areaSqft: 2030 })]), "areaSqft").agree).toBe(true);
    expect(byField(compareDocuments([doc("a", { areaSqft: 2000 }), doc("b", { areaSqft: 2200 })]), "areaSqft").agree).toBe(false);
  });

  it("normalises villages, and leaves per-document identifiers out of the comparison", () => {
    const r = compareDocuments([
      doc("a", { village: "Khadakwadi", registrationNumber: "4521/2019", documentDate: "2019-03-12" }),
      doc("b", { village: "खडकवाडी", registrationNumber: "1/2020", documentDate: "2020-01-01" }),
    ]);
    expect(byField(r, "village").agree).toBe(true);
    expect(r.map((f) => f.field)).not.toContain("registrationNumber");
    expect(r.map((f) => f.field)).not.toContain("documentDate");
  });

  it("counts a sale deed's buyer as an owner when comparing with the 7/12", () => {
    const r = compareDocuments([
      doc("deed", { ownerName: "Ramesh Patil", buyerName: "Sunil Joshi" }),
      doc("712", { ownerNames: ["Sunil Joshi"] }),
    ]);
    expect(byField(r, "ownerName").agree).toBe(true);
  });

  it("marks corrected values and omits fields no document has", () => {
    const r = compareDocuments([doc("a", { surveyNumber: "10" }, ["surveyNumber"]), doc("b", {})]);
    expect(byField(r, "surveyNumber").values).toEqual([{ documentId: "a", documentName: "a.pdf", value: "10", corrected: true }]);
    expect(r.map((x) => x.field)).toEqual(["surveyNumber"]);
  });
});

describe("corrections", () => {
  it("merges, overrides and removes with an empty string", () => {
    const merged = mergeCorrections({ village: "Old", surveyNumber: "1/1" }, { village: "New", surveyNumber: "  ", areaSqft: "1,250" });
    expect(merged).toEqual({ village: "New", areaSqft: 1250 });
  });

  it("rejects a non-numeric area", () => {
    expect(() => mergeCorrections({}, { areaSqft: "lots" })).toThrow(/positive number/);
  });

  it("layers corrections over extraction without mutating it", () => {
    const extracted = { ownerName: "Raamesh", ownerNames: ["Raamesh", "Other"], village: "Khadakwadi" };
    const eff = effectiveFields(extracted, { ownerName: "Ramesh Patil" });
    expect(eff.ownerNames).toEqual(["Ramesh Patil"]);
    expect(eff.village).toBe("Khadakwadi");
    expect(extracted.ownerName).toBe("Raamesh");
  });

  it("tolerates a bad stored column", () => {
    expect(parseCorrections("not json")).toEqual({});
    expect(parseCorrections(null)).toEqual({});
  });
});

describe("verification after review", () => {
  const facts = { surveyNumber: "233/12", areaSqft: 2000, ownerName: "Ramesh Patil", village: "Khadakwadi" };
  const lowScan = 40;
  const base = (fields: any) => ({ kind: "seven_twelve", detectedKind: "seven_twelve", kindScore: 1, fields, evidence: {}, expected: [], found: [], completeness: 1 }) as any;

  it("holds back a mismatch on a poor scan, but not a corrected field", () => {
    const wrong = base({ surveyNumber: "999/1", village: "Khadakwadi" });
    const held = verifyAgainstProperty(wrong, facts, "seven_twelve", lowScan);
    expect(held.checks.find((c) => c.field === "surveyNumber")!.status).toBe("unverifiable");

    const reviewed = verifyAgainstProperty(wrong, facts, "seven_twelve", lowScan, undefined, ["surveyNumber"]);
    const c = reviewed.checks.find((x) => x.field === "surveyNumber")!;
    expect(c.status).toBe("mismatch");
    expect(c.reviewed).toBe(true);
    expect(reviewed.checks.find((x) => x.field === "village")!.reviewed).toBeUndefined();
  });

  it("verifies a corrected survey number against the record", () => {
    const r = verifyAgainstProperty(base({ surveyNumber: "233/12" }), facts, "seven_twelve", lowScan, undefined, ["surveyNumber"]);
    expect(r.checks.find((c) => c.field === "surveyNumber")).toMatchObject({ status: "match", reviewed: true });
  });
});

describe("registration number and date formats", () => {
  it("reads English and Marathi document numbers", () => {
    expect(extractRegistrationNumber("Document No. 4521/2019")?.value).toBe("4521/2019");
    expect(extractFields("दस्त क्रमांक ४५२१/२०१९").fields.registrationNumber).toBe("4521/2019");
  });

  it("reads numeric, named and Devanagari dates", () => {
    expect(extractDate("Date: 12/03/2019")?.iso).toBe("2019-03-12");
    expect(extractDate("Dated 12-Mar-2019")?.iso).toBe("2019-03-12");
    expect(extractDate("12 March 2019")?.iso).toBe("2019-03-12");
    expect(extractFields("दिनांक १२/०३/२०१९").fields.documentDate).toBe("2019-03-12");
  });
});
