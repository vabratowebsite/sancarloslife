import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { googleMapsUrl, type MapMarker, popupPlace } from "@/components/divi/SiteMap";

const dir = join(process.cwd(), "src/content/maps");
const maps = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => ({ f, d: JSON.parse(readFileSync(join(dir, f), "utf8")) as { polygons: { title: string }[]; markers: MapMarker[] } }));
const metres = (a: MapMarker, b: MapMarker) => Math.hypot((a.lat - b.lat) * 111320, (a.lng - b.lng) * 88300);

describe("map data", () => {
  it("shows one position for a place that appears on several maps", () => {
    const seen = new Map<string, MapMarker>();
    for (const { f, d } of maps)
      for (const m of d.markers) {
        if (m.title === "Bus Stop" || m.title === "Bus Station" || / - |Trail|Playground/.test(m.title)) continue;
        const first = seen.get(m.title);
        if (first) expect(metres(first, m), `${m.title} in ${f}`).toBeLessThan(45);
        else seen.set(m.title, m);
      }
  });
  it("leaves out places that are no longer there", () => {
    const names = maps.flatMap((m) => m.d.markers.map((x) => x.title)).join("|");
    expect(names).not.toMatch(/SamTrans|Transit District|CHW Sequoia|Pedriatic|Fire Alarm/);
  });
  it("names every neighborhood shape", () => {
    expect(maps.flatMap((m) => m.d.polygons).every((p) => p.title && !/Beverley|Map$/.test(p.title))).toBe(true);
  });
  it("links to Google Maps by name and address", () => {
    expect(googleMapsUrl({ title: "Burton Park", address: "900 Chestnut St" })).toBe("https://www.google.com/maps/search/?api=1&query=Burton%20Park%2C%20900%20Chestnut%20St");
  });
  it("keeps a pin's list inside the map", () => {
    for (const [w, h] of [[1280, 560], [340, 357]])
      for (const x of [14, w / 2, w - 14])
        for (const y of [30, h / 2, h - 4]) {
          const s = popupPlace({ x, y }, w, h);
          const left = x + Number(s.left.match(/([+-]?\d+)px/)![1]);
          expect(left).toBeGreaterThanOrEqual(0);
          expect(left + 240).toBeLessThanOrEqual(w);
          if ("top" in s) expect(y - 24 + 32 + s.maxHeight).toBeLessThanOrEqual(h);
          else expect(y - 32 - s.maxHeight).toBeGreaterThanOrEqual(0);
          expect(s.maxHeight).toBeGreaterThan(110);
        }
  });
});
