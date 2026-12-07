import { describe, it, expect } from "vitest";
import { buildDataNotes } from "@/modules/reports/report.service";

const base = { courtDescriptions: [], newsCount: 0, documentCount: 0, predictionKinds: [] as string[] };

describe("buildDataNotes", () => {
  it("flags generated court cases and news as sample data", () => {
    const notes = buildDataNotes({ ...base, courtDescriptions: ["Generated dispute", null], newsCount: 2 }).join(" ");
    expect(notes).toContain("2 of 2 court cases are generated sample data");
    expect(notes).toContain("News mentions are generated sample articles");
  });

  it("separates eCourtsIndia cases from generated ones", () => {
    expect(buildDataNotes({ ...base, courtDescriptions: ["x (source eCourtsIndia)", "y"] }).join(" ")).toContain("1 of 2 court case");
    expect(buildDataNotes({ ...base, courtDescriptions: ["x (source eCourtsIndia)"] }).join(" ")).toContain("fetched from eCourtsIndia");
  });

  it("describes each model only when it has a prediction", () => {
    expect(buildDataNotes(base).join(" ")).not.toContain("Kaggle");
    const notes = buildDataNotes({ ...base, documentCount: 1, predictionKinds: ["price_tier", "rule_surrogate"] }).join(" ");
    expect(notes).toContain("real Kaggle");
    expect(notes).toContain("not a prediction of real-world risk");
    expect(notes).toContain("Documents come from uploads");
  });
});
