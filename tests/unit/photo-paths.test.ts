import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import uses from "@/content/photo-uses.json";
import { librarySource, toPhotoPaths, uploadPath, wpUrl } from "@/lib/photos/paths";

describe("photo addresses", () => {
  it("maps a library photo to the upload it came from", () => {
    expect(librarySource("1737-Greenwood-Ave.jpg")).toEqual({ rel: "2026/10/1737-Greenwood-Ave.jpg" });
  });
  it("knows a library photo that was renamed on import", () => {
    expect(librarySource("San-Carlos-Life-Restaurant-Shop-Logo-2.png")?.rel).toBe("2024/08/San-Carlos-Life-Restaurant-Shop-Logo.png");
  });
  it("maps the sizes the library makes to the full photo plus a crop", () => {
    expect(librarySource("1737-Greenwood-Ave-400x300.jpg")).toEqual({ rel: "2026/10/1737-Greenwood-Ave.jpg", resize: { width: 400, height: 300 } });
    expect(librarySource("1737-Greenwood-Ave-1920x1080.jpg")).toEqual({ rel: "2026/10/1737-Greenwood-Ave.jpg", resize: { width: 1920 } });
  });
  it("knows the uploads WordPress has no record of", () => {
    expect(librarySource("San-Carlos-Zoning-Map.jpg")).toEqual({ rel: "2024/04/San-Carlos-Zoning-Map.jpg" });
  });
  it("leaves files uploaded in the admin to Payload", () => {
    expect(librarySource("brand-new-upload.jpg")).toBeNull();
  });
  it("refuses anything that isn't a plain upload path", () => {
    for (const p of ["../../etc/passwd", "2022/07/../../x.jpg", "2022/07/x.php", "2022/07/a/b.jpg", "2022/07/..jpg/x", "https://evil.example/x.jpg", ""]) expect(uploadPath(p), p).toBeNull();
    expect(librarySource("../x.jpg")).toBeNull();
    expect(uploadPath("2022/07/x-1024x574.jpg")).toBe("2022/07/x-1024x574.jpg");
  });
  it("only ever reads from the old site's uploads folder", () => {
    expect(wpUrl("2022/07/a b#.jpg")).toBe("https://sancarloslife.com/wp-content/uploads/2022/07/a%20b%23.jpg");
  });
  it("points page HTML at this site, and leaves other links alone", () => {
    expect(toPhotoPaths('<img src="https://sancarloslife.com/wp-content/uploads/2022/07/a.jpg" srcset="https://www.sancarloslife.com/wp-content/uploads/2022/07/a-300x200.jpg 300w"><a href="https://sancarloslife.com/x/">')).toBe(
      '<img src="/photos/2022/07/a.jpg" srcset="/photos/2022/07/a-300x200.jpg 300w"><a href="https://sancarloslife.com/x/">',
    );
  });
  it("copied stylesheets no longer depend on the old site for photos", () => {
    for (const f of readdirSync("public/live/css")) expect(readFileSync(`public/live/css/${f}`, "utf8"), f).not.toContain("sancarloslife.com/wp-content/uploads");
  });
  it("every photo in the copy list is a valid upload", () => {
    expect(uses.length).toBeGreaterThan(600);
    for (const rel of uses) expect(uploadPath(rel), rel).toBe(rel);
  });
});
