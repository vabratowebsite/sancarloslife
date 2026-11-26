"use client";

import { useState } from "react";

import { YouTubeLite } from "./YouTubeLite";

/**
 * The live site's video sliders and YouTube galleries: one large video with the others as
 * thumbnails below. Galleries (`titles` given) show three thumbnails a row with their titles.
 */
export function VideoSlider({ ids, label, titles }: { ids: string[]; label: string; titles?: string[] }) {
  const [current, setCurrent] = useState(0);
  if (ids.length === 1) return <YouTubeLite id={ids[0]} title={label} />;
  const gallery = Boolean(titles?.some(Boolean));
  return (
    <div>
      <YouTubeLite key={ids[current]} id={ids[current]} title={titles?.[current] || `${label}, video ${current + 1} of ${ids.length}`} />
      <ul className={`mt-3 grid gap-x-2.5 gap-y-4 ${gallery ? "grid-cols-2 min-[981px]:grid-cols-3" : "grid-cols-4 gap-2"}`}>
        {ids.map((id, i) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => setCurrent(i)}
              aria-pressed={i === current}
              aria-label={titles?.[i] ? `Play “${titles[i]}”` : `Show video ${i + 1} of ${ids.length}`}
              className={`block w-full overflow-hidden border-2 text-left ${gallery ? "" : "rounded-button"} ${i === current ? "border-teal-700" : "border-transparent opacity-90 hover:opacity-100"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`https://i.ytimg.com/vi/${id}/${gallery ? "hqdefault" : "mqdefault"}.jpg`} alt="" loading="lazy" className="aspect-video w-full object-cover" />
            </button>
            {gallery && titles?.[i] ? <p className="mt-1 text-center text-[12px] leading-snug text-wp-gray">{titles[i]}</p> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
