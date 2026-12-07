import { describe, it, expect } from "vitest";
import { buildOwnershipEvents, type OwnershipDoc } from "@/modules/ownership/ownership.service";

const doc = (o: Partial<OwnershipDoc>): OwnershipDoc => ({
  id: "d1", name: "doc.pdf", typeSlug: "sale-deed", uploadedAt: new Date("2026-03-01"), reviewStatus: "unreviewed", fields: {}, ownerCheck: null, ...o,
});

describe("buildOwnershipEvents", () => {
  it("builds a sorted timeline with undated events last", () => {
    const events = buildOwnershipEvents({
      recordOwner: "Asha Patil",
      documents: [
        doc({ id: "s1", fields: { ownerName: "Ravi Kale", buyerName: "Asha Patil", documentDate: "2019-05-10" } }),
        doc({ id: "t1", typeSlug: "7-12-extract", fields: { ownerNames: ["Ravi Kale", "Sita Kale"] } }),
      ],
      conflicts: [{ id: "m1", status: "pending", createdAt: new Date("2026-04-01"), names: ["Asha Patil", "Mohan Jadhav"] }],
    });
    expect(events.map((e) => e.kind)).toEqual(["sale_deed", "seven_twelve", "ownership_conflict", "record_owner"]);
    expect(events[0]).toMatchObject({ from: "Ravi Kale", to: "Asha Patil", date: "2019-05-10", verified: false });
    expect(events[1]).toMatchObject({ names: ["Ravi Kale", "Sita Kale"], date: "2026-03-01" });
    expect(events[3].date).toBeNull();
  });

  it("uses the reviewer's corrected fields and marks reviewed documents verified", () => {
    const [e] = buildOwnershipEvents({
      recordOwner: null,
      documents: [doc({ reviewStatus: "corrected", fields: { ownerName: "Corrected Seller", buyerName: "Buyer" } })],
      conflicts: [],
    });
    expect(e).toMatchObject({ from: "Corrected Seller", verified: true, date: null });
  });

  it("marks the record owner verified only when a title document's owner check matched", () => {
    const base = { recordOwner: "Asha Patil", conflicts: [] };
    const ver = (ownerCheck: string | null) => buildOwnershipEvents({ ...base, documents: [doc({ typeSlug: "7-12-extract", ownerCheck, fields: {} })] })[0];
    expect(ver("match").verified).toBe(true);
    expect(ver("mismatch").verified).toBe(false);
  });

  it("returns nothing when there is no data", () => {
    expect(buildOwnershipEvents({ recordOwner: null, documents: [], conflicts: [] })).toEqual([]);
  });
});
