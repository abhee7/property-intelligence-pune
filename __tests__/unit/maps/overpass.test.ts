import { describe, it, expect } from "vitest";
import { summariseNearby, distanceM } from "@/providers/maps/overpass";


describe("summariseNearby", () => {
  it("classifies, sorts by distance and caps each kind", () => {
    const els = [
      { lat: 18.5, lon: 73.85 + 0.005, tags: { amenity: "school", name: "Far school" } },
      { lat: 18.5, lon: 73.85 + 0.001, tags: { amenity: "school", name: "Near school" } },
      { center: { lat: 18.5, lon: 73.851 }, tags: { amenity: "clinic" } },
      { lat: 18.5, lon: 73.852, tags: { highway: "bus_stop" } },
      { lat: 18.5, lon: 73.852, tags: { shop: "bakery" } },
    ];
    const out = summariseNearby(els, 18.5, 73.85);
    expect(out.filter((p) => p.kind === "school").map((p) => p.name)).toEqual(["Near school", "Far school"]);
    expect(out.map((p) => p.kind).sort()).toEqual(["hospital", "school", "school", "transit"]);
    expect(distanceM(18.5, 73.85, 18.5, 73.851)).toBeGreaterThan(100);
  });
});
