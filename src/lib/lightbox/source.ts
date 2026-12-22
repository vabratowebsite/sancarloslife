/** Pure helpers of the photo pop-up (components/media/Lightbox): which file to show large, and what to say about it. */

const IMAGE_FILE = /\.(?:jpe?g|png|webp|avif|gif)(?:[?#].*)?$/i;

export const isImageHref = (href: string | null | undefined): href is string => Boolean(href && IMAGE_FILE.test(href));

/** The largest file an <img> knows: the original behind a next/image address, the widest srcset entry, else its src. */
export function largest(src: string, srcset = ""): string {
  const original = (u: string) => {
    const m = u.match(/\/_next\/image\/?\?(.*)$/);
    return m ? (new URLSearchParams(m[1].replace(/&amp;/g, "&")).get("url") ?? u) : u;
  };
  if (/\/_next\/image/.test(src)) return original(src);
  const widest = srcset
    .split(/,\s+/)
    .map((part) => part.trim().match(/^(\S+)\s+(\d+)w$/))
    .filter((m): m is RegExpMatchArray => Boolean(m))
    .sort((a, b) => Number(b[2]) - Number(a[2]))[0];
  return widest ? widest[1] : src;
}

/** Caption under a photo: its own caption, else its title, else its description; never a file name. */
export function captionOf(...candidates: (string | null | undefined)[]): string {
  for (const c of candidates) {
    const text = (c ?? "").replace(/\s+/g, " ").replace(/^PHOTO:\s*/i, "").trim();
    if (text && !IMAGE_FILE.test(text) && !/^[\w-]+$/.test(text)) return text;
  }
  return "";
}
