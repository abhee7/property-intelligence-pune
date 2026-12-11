import { describe, it, expect, afterEach } from "vitest";
import { assembleLandRecords, summarize, landKind } from "@/providers/land-records/assemble";
import { mahabhumi } from "@/providers/land-records";

const row = (over: any = {}) => ({
  id: "d1", originalName: "seven-twelve.pdf", reviewStatus: "unreviewed", correctedData: "{}",
  documentType: { slug: "7-12-extract", name: "7/12 extract" },
  extractedData: JSON.stringify({
    fields: { surveyNumber: "268/9", village: "Testpur", areaSqft: 10000, ownerNames: ["Asha Example", "Ravi Sample"] },
    verification: { overall: "discrepancies", checks: [{ label: "Area", status: "mismatch", extracted: 10000, recorded: 5000 }] },
  }),
  ...over,
});

describe("assembleLandRecords", () => {
  it("marks OCR fields as ocr and reports missing 8A and property card", () => {
    const r = assembleLandRecords([row()]);
    expect(r.documents[0].surveyNumber).toEqual({ value: "268/9", source: "ocr" });
    expect(r.documents[0].holders?.source).toBe("ocr");
    expect(r.missing).toEqual(["8A", "Property card"]);
    expect(r.officialRecords.state).toBe("ACCESS_REQUEST_REQUIRED");
    expect(summarize(r)).toMatchObject({ documents: 1, reviewed: 0, discrepancies: 1 });
  });

  it("marks corrected fields as reviewer, the rest stay ocr", () => {
    const r = assembleLandRecords([row({ reviewStatus: "corrected", correctedData: JSON.stringify({ village: "Fixedpur", ownerName: "Mina Invented" }) })]);
    const d = r.documents[0];
    expect(d.village).toEqual({ value: "Fixedpur", source: "reviewer" });
    expect(d.holders).toEqual({ value: ["Mina Invented"], source: "reviewer" });
    expect(d.surveyNumber?.source).toBe("ocr");
    expect(summarize(r).reviewed).toBe(1);
  });

  it("marks every field reviewer when confirmed unchanged", () => {
    const d = assembleLandRecords([row({ reviewStatus: "confirmed" })]).documents[0];
    expect(d.surveyNumber?.source).toBe("reviewer");
    expect(d.areaSqft?.source).toBe("reviewer");
  });

  it("ignores non-land documents and clears missing when 8A and property card exist", () => {
    const eight = row({ id: "d2", documentType: { slug: "8a-extract", name: "8A extract" } });
    const card = row({ id: "d3", documentType: { slug: "property-card", name: "Property card" } });
    const deed = row({ id: "d4", documentType: { slug: "sale-deed", name: "Sale deed" } });
    const r = assembleLandRecords([row(), eight, card, deed]);
    expect(r.documents).toHaveLength(3);
    expect(r.missing).toEqual([]);
    expect(landKind({ slug: "sale-deed", name: "Sale deed" })).toBeNull();
  });

  it("flags disagreeing survey numbers across documents", () => {
    const other = row({ id: "d2", documentType: { slug: "8a-extract", name: "8A extract" }, extractedData: JSON.stringify({ fields: { surveyNumber: "999/1" } }) });
    const r = assembleLandRecords([row(), other]);
    expect(r.consistency.find((c) => c.field === "surveyNumber")?.agree).toBe(false);
  });

  it("returns an empty, safe result for malformed stored data", () => {
    const r = assembleLandRecords([row({ extractedData: "not json", correctedData: "x" })]);
    expect(r.documents[0].surveyNumber).toBeUndefined();
  });
});

describe("mahabhumi check", () => {
  afterEach(() => { delete process.env.ENABLE_MAHABHUMI; delete process.env.MAHABHUMI_API_KEY; delete process.env.MAHABHUMI_API_BASE_URL; });

  it("flag off", async () => {
    const r = await mahabhumi.check({ live: false });
    expect(r).toMatchObject({ state: "ACCESS_REQUEST_REQUIRED", enabled: false, configured: false });
  });
  it("on without credentials", async () => {
    process.env.ENABLE_MAHABHUMI = "true";
    const r = await mahabhumi.check({ live: true });
    expect(r).toMatchObject({ state: "ACCESS_REQUEST_REQUIRED", enabled: true, configured: false });
  });
  it("on with credentials still awaits documentation", async () => {
    process.env.ENABLE_MAHABHUMI = "true";
    process.env.MAHABHUMI_API_KEY = "k";
    process.env.MAHABHUMI_API_BASE_URL = "https://example.invalid";
    const r = await mahabhumi.check({ live: true });
    expect(r).toMatchObject({ state: "ACCESS_REQUEST_REQUIRED", enabled: true, configured: true });
    expect(r.notes).toMatch(/awaits official API documentation/);
  });
});
