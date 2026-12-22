"use client";

import { useEffect, useMemo, useRef, useState } from "react";

/**
 * The live site's WP Go Maps maps (neighborhood outlines and places), rebuilt without a map
 * library: OpenStreetMap tiles in Web Mercator plus an SVG layer. Drag to move, +/− to zoom;
 * each neighborhood links to its page; places are focusable pins with their name.
 * Data: src/content/maps/map-<id>.json (from the live site's WP Go Maps REST API).
 */
export type MapPolygon = { title: string; fill: string; hover: string; line: string; opacity: number; href: string; points: [number, number][] };
export type MapMarker = { title: string; address?: string; lat: number; lng: number; href?: string };

/** Opens the place in Google Maps, by name and address, so the reader lands on Google's own listing. */
export const googleMapsUrl = (m: Pick<MapMarker, "title" | "address">) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([m.title, m.address].filter(Boolean).join(", "))}`;

/** Where a pin's list opens: toward the roomier half of the map, and never past its edges. */
export function popupPlace(pin: { x: number; y: number }, width: number, height: number) {
  const half = 120; // half of w-60
  const edge = 8;
  const middle = Math.min(Math.max(pin.x, half + edge), width - half - edge);
  const up = pin.y > height / 2;
  return {
    left: `calc(50% + ${Math.round(middle - pin.x - half)}px)`,
    maxHeight: Math.round(Math.min(256, (up ? pin.y - 32 : height - pin.y) - edge * 2)),
    ...(up ? { bottom: 32 } : { top: 32 }),
  };
}

const TILE = 256;
const lon2x = (lng: number, z: number) => ((lng + 180) / 360) * TILE * 2 ** z;
const lat2y = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * TILE * 2 ** z;
};

export function SiteMap({ polygons, markers = [], height: fullHeight = 560, label }: { polygons: MapPolygon[]; markers?: MapMarker[]; height?: number; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1100);
  // Phones get a squarer frame, so the shapes fill it.
  const phone = width < 560;
  const height = phone ? Math.min(fullHeight, Math.round(width * 1.05)) : fullHeight;
  const [hover, setHover] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  const bounds = useMemo(() => {
    const pts = [...polygons.flatMap((p) => p.points), ...markers.map((m) => [m.lat, m.lng] as [number, number])];
    const lats = pts.map((p) => p[0]);
    const lngs = pts.map((p) => p[1]);
    return { n: Math.max(...lats), s: Math.min(...lats), e: Math.max(...lngs), w: Math.min(...lngs) };
  }, [polygons, markers]);

  /** The closest zoom that shows everything with a margin; in between whole levels the tiles are scaled. */
  const fitZoom = useMemo(() => {
    const w = lon2x(bounds.e, 0) - lon2x(bounds.w, 0);
    const h = lat2y(bounds.s, 0) - lat2y(bounds.n, 0);
    const z = Math.min(Math.log2((width * 0.9) / (w || 1e-9)), Math.log2((height * 0.84) / (h || 1e-9)));
    return Math.min(16, Math.max(11, Math.floor(z * 4) / 4));
  }, [bounds, width, height]);

  const [zoom, setZoom] = useState<number | null>(null);
  const z = zoom ?? fitZoom;
  const center = { lat: (bounds.n + bounds.s) / 2, lng: (bounds.e + bounds.w) / 2 };
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // World pixel of the view's top-left corner.
  const cx = lon2x(center.lng, z) - offset.x;
  const cy = lat2y(center.lat, z) - offset.y;
  const left = Math.round(cx - width / 2);
  const top = Math.round(cy - height / 2);
  // Rounded so the server and the browser draw identical coordinates (no hydration mismatch).
  const px = (lat: number, lng: number) => [Math.round((lon2x(lng, z) - left) * 10) / 10, Math.round((lat2y(lat, z) - top) * 10) / 10] as const;

  const tiles: { x: number; y: number; key: string }[] = [];
  const tz = Math.round(z); // tiles exist for whole zoom levels only
  const size = TILE * 2 ** (z - tz);
  const max = 2 ** tz;
  for (let tx = Math.floor(left / size); tx <= Math.floor((left + width) / size); tx++)
    for (let ty = Math.floor(top / size); ty <= Math.floor((top + height) / size); ty++)
      if (ty >= 0 && ty < max) tiles.push({ x: tx, y: ty, key: `${tz}/${tx}/${ty}` });

  const centroid = (pts: [number, number][]) => {
    const xs = pts.map((p) => px(p[0], p[1]));
    return [xs.reduce((a, b) => a + b[0], 0) / xs.length, xs.reduce((a, b) => a + b[1], 0) / xs.length];
  };

  const zoomBy = (d: number) => {
    const nz = Math.min(18, Math.max(11, d > 0 ? Math.floor(z + 1) : Math.ceil(z - 1)));
    setOffset((o) => ({ x: o.x * 2 ** (nz - z), y: o.y * 2 ** (nz - z) }));
    setZoom(nz);
    setOpen(null);
  };

  // Pins closer than 34px are grouped into one numbered button (opens a list), so every
  // target keeps the 24px size and spacing WCAG 2.5.8 asks for; none sit under the zoom buttons.
  const clusters: { x: number; y: number; items: MapMarker[] }[] = [];
  for (const m of markers) {
    const [x, y] = px(m.lat, m.lng);
    if (x < 14 || y < 30 || x > width - 14 || y > height - 4) continue;
    if (x > width - 64 && y < 112) continue; // behind the zoom buttons
    const near = clusters.find((c) => Math.hypot(c.x - x, c.y - y) < 34);
    if (near) near.items.push(m);
    else clusters.push({ x, y, items: [m] });
  }

  return (
    <div className="not-prose">
      <div
        ref={box}
        className="relative select-none overflow-hidden rounded-card border border-ink-500/20 bg-sand-100 touch-pan-y"
        style={{ height }}
        role="group"
        aria-label={label}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("a,button")) return;
          drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d) setOffset({ x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y });
        }}
        onPointerUp={() => (drag.current = null)}
        // A vertical swipe on a phone scrolls the page past the map instead of getting stuck on it.
        onPointerCancel={() => (drag.current = null)}
      >
        {tiles.map((t) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={t.key}
            src={`https://tile.openstreetmap.org/${tz}/${((t.x % max) + max) % max}/${t.y}.png`}
            alt=""
            width={Math.ceil(size)}
            height={Math.ceil(size)}
            draggable={false}
            className="absolute max-w-none"
            style={{ left: Math.round(t.x * size) - left, top: Math.round(t.y * size) - top, width: Math.ceil(size), height: Math.ceil(size) }}
          />
        ))}
        <svg className="absolute inset-0" width={width} height={height} aria-hidden={polygons.length === 0}>
          {polygons.map((p) => {
            const d = p.points.map(([la, lo], i) => `${i ? "L" : "M"}${px(la, lo).join(",")}`).join("") + "Z";
            const on = hover === p.title;
            const shape = (
              <path
                d={d}
                fill={on ? p.hover : p.fill}
                fillOpacity={on ? Math.max(p.opacity, 0.6) : p.opacity}
                stroke={p.line}
                strokeOpacity={0.7}
                strokeWidth={on ? 2.5 : 1.5}
                onMouseEnter={() => setHover(p.title)}
                onMouseLeave={() => setHover(null)}
              />
            );
            return p.href ? (
              <a key={p.title} href={p.href} aria-label={`${p.title} neighborhood`} onFocus={() => setHover(p.title)} onBlur={() => setHover(null)}>
                {shape}
              </a>
            ) : (
              <g key={p.title}>{shape}</g>
            );
          })}
          {polygons.length > 1 &&
            polygons.map((p) => {
              const [x, y] = centroid(p.points);
              return (
                <text key={`l-${p.title}`} x={x} y={y} textAnchor="middle" className="pointer-events-none fill-ink-900 font-heading uppercase tracking-wide" style={{ fontSize: phone ? 10.5 : 15, paintOrder: "stroke", stroke: "white", strokeWidth: 3 }}>
                  {p.title}
                </text>
              );
            })}
        </svg>
        {clusters.map((c, i) => (
          <div key={i} className="absolute" style={{ left: c.x, top: c.y, transform: "translate(-50%, -100%)", zIndex: open === i ? 20 : undefined }}>
            <button
              type="button"
              className="grid h-6 min-w-6 place-items-center rounded-full border-2 border-white bg-teal-700 px-1 text-[11px] font-bold leading-none text-white shadow-card focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-900"
              aria-label={c.items.length === 1 ? c.items[0].title : `${c.items.length} places: ${c.items.map((m) => m.title).join(", ")}`}
              aria-expanded={open === i}
              onClick={() => setOpen(open === i ? null : i)}
            >
              {c.items.length === 1 ? "•" : c.items.length}
            </button>
            {open === i && (
              <div className="absolute z-10 w-60 overflow-y-auto rounded-card bg-white p-3 text-left text-sm shadow-card" style={popupPlace(c, width, height)}>
                <ul className="list-none space-y-2">
                  {c.items.map((m) => (
                    <li key={`${m.title}-${m.lat}-${m.lng}`} className="list-none">
                      <p className="font-bold text-ink-900">{m.href ? <a href={m.href} className="text-teal-700 underline">{m.title}</a> : m.title}</p>
                      {m.address && <p className="text-ink-500">{m.address}</p>}
                      <a href={googleMapsUrl(m)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-6 items-center text-teal-700 underline" aria-label={`${m.title} in Google Maps (opens in a new tab)`}>
                        Open in Google Maps
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}
        <div className="absolute right-3 top-3 flex flex-col overflow-hidden rounded-md bg-white shadow-card">
          <button type="button" className="h-9 w-9 text-lg text-ink-900 hover:bg-teal-50" onClick={() => zoomBy(1)} aria-label="Zoom in">
            +
          </button>
          <button type="button" className="h-9 w-9 border-t border-ink-500/20 text-lg text-ink-900 hover:bg-teal-50" onClick={() => zoomBy(-1)} aria-label="Zoom out">
            −
          </button>
        </div>
        <p className="absolute bottom-0 right-0 normal-case bg-white/80 px-2 py-0.5 text-[11px] text-ink-500">
          ©{" "}
          <a href="https://www.openstreetmap.org/copyright" className="underline" target="_blank" rel="noopener noreferrer">
            OpenStreetMap
          </a>{" "}
          contributors
        </p>
      </div>
      {polygons.length > 1 && (
        <ul className="mt-4 flex list-none flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
          {polygons.map((p) => (
            <li key={p.title} className="list-none">
              <a href={p.href} className="inline-flex min-h-6 items-center gap-2 font-heading uppercase tracking-wide text-teal-700 hover:underline">
                <span className="inline-block h-3 w-3 rounded-sm" style={{ background: p.hover }} aria-hidden />
                {p.title}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
