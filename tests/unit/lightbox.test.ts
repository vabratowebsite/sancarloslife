import { describe, expect, it } from "vitest";

import { captionOf, isImageHref, largest } from "@/lib/lightbox/source";

describe("photo pop-up", () => {
  it("opens the original behind a resized next/image address", () => {
    expect(largest("/_next/image/?url=%2Fapi%2Fmedia%2Ffile%2Fa%20b.jpg&w=640&q=75")).toBe("/api/media/file/a b.jpg");
  });
  it("picks the widest file a photo offers", () => {
    expect(largest("/photos/2022/01/a-300x200.jpg", "/photos/2022/01/a-300x200.jpg 300w, /photos/2022/01/a.jpg 1200w")).toBe("/photos/2022/01/a.jpg");
    expect(largest("/photos/2022/01/a.jpg")).toBe("/photos/2022/01/a.jpg");
  });
  it("only treats links to photos as photos", () => {
    expect(isImageHref("/photos/2022/01/a.JPG")).toBe(true);
    expect(isImageHref("/history/")).toBe(false);
    expect(isImageHref("/photos/2020/05/guide.pdf")).toBe(false);
  });
  it("uses a real caption, never a file name", () => {
    expect(captionOf("", "IMG_2034", "PHOTO: Laurel Street in 1920")).toBe("Laurel Street in 1920");
    expect(captionOf("photo-1.jpg", null)).toBe("");
  });
});
