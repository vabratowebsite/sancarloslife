"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { type MapMarker, type MapPolygon, SiteMap } from "@/components/divi/SiteMap";

type MapData = { polygons: MapPolygon[]; markers: MapMarker[] };
type Spot = { el: HTMLElement; data: MapData; label: string };

/** The WP Go Maps the copied pages use, by the plugin's map id. 29 was the phone copy of 18, which already fits phones. */
const DATA: Record<string, () => Promise<{ default: unknown }>> = {
  "18": () => import("@/content/maps/map-18.json"),
  "21": () => import("@/content/maps/map-21.json"),
  "22": () => import("@/content/maps/map-22.json"),
  "24": () => import("@/content/maps/map-24.json"),
  "25": () => import("@/content/maps/map-25.json"),
  "27": () => import("@/content/maps/map-27.json"),
  "28": () => import("@/content/maps/map-28.json"),
  "29": () => import("@/content/maps/map-18.json"),
  "32": () => import("@/content/maps/map-32.json"),
};

/**
 * Draws the site's own map (SiteMap: neighborhood outlines, numbered place pins, no Google Maps) where
 * the pages copied from WordPress had the WP Go Maps plugin (owner's choice, 2026-12-23: she prefers it
 * to the original). The plugin's leftovers (category filter, directions form) are hidden in overrides.css.
 */
export function LiveMaps({ title }: { title: string }) {
  const [spots, setSpots] = useState<Spot[]>([]);
  useEffect(() => {
    let on = true;
    const boxes = [...document.querySelectorAll<HTMLElement>(".wpgmza_map[data-map-id]")].filter((el) => DATA[el.dataset.mapId!]);
    Promise.all(
      boxes.map(async (el) => ({ el, data: (await DATA[el.dataset.mapId!]()).default as MapData, label: `Map of ${title}` })),
    ).then((list) => {
      if (!on) return;
      list.forEach(({ el }) => el.replaceChildren());
      setSpots(list);
    });
    return () => {
      on = false;
    };
  }, [title]);
  return (
    <>
      {spots.map((s, i) =>
        createPortal(
          <div className="scl-widget">
            <SiteMap polygons={s.data.polygons} markers={s.data.markers} label={s.label} />
          </div>,
          s.el,
          `map-${i}`,
        ),
      )}
    </>
  );
}
