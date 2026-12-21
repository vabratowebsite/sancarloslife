"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { BbWidget } from "@/components/realestate/BbWidget";
import { IDX_SLOTS, type IdxWidget } from "@/content/idx";

export type LiveSlotData = {
  /** Buying Buddy activation key; without one the slots show the contact box. */
  idxKey?: string;
  /** Buying Buddy filter per neighborhood slug (admin: Neighborhoods → "Buying Buddy filter"). */
  hoods: Record<string, { name: string; filterId: string | null }>;
  phone: string;
  email: string;
};

type Slot = { el: HTMLElement; widgets: IdxWidget[]; hood?: string };

function IdxFallback({ data, hood }: { data: LiveSlotData; hood?: string }) {
  const where = hood ? data.hoods[hood]?.name ?? "this neighborhood" : "San Carlos";
  return (
    <div className="scl-idx-fallback">
      <h4>Homes for sale in {where}</h4>
      <p>
        Live listings are on their way to the new San Carlos Life. Meanwhile, Viv and Mark can send you every new listing that fits what
        you&rsquo;re looking for.
      </p>
      <p>
        <a className="et_pb_button" href={`tel:${data.phone.replace(/[^\d+]/g, "")}`}>
          Call {data.phone}
        </a>{" "}
        <a className="et_pb_button" href={`mailto:${data.email}`}>
          Email us
        </a>
      </p>
    </div>
  );
}

function IdxSlot({ slot, data }: { slot: Slot; data: LiveSlotData }) {
  const fallback = <IdxFallback data={data} hood={slot.hood} />;
  if (!data.idxKey) return fallback;
  const filterId = slot.hood ? data.hoods[slot.hood]?.filterId?.trim() : undefined;
  return (
    <>
      {slot.widgets.map((w, i) => {
        const cfg = IDX_SLOTS[w];
        // A neighborhood's own filter replaces the default for its results and map.
        const filter = filterId && (w === "results" || w === "map") ? filterId : cfg.filter;
        return (
          <section key={w} aria-label={slot.hood ? `Homes for sale in ${data.hoods[slot.hood]?.name ?? slot.hood}` : "MLS listings"} data-idx-widget={w}>
            <BbWidget
              activationKey={data.idxKey!}
              type={cfg.type}
              filter={filter}
              height={cfg.height}
              disclaimer={i === slot.widgets.length - 1}
              fallback={fallback}
            />
          </section>
        );
      })}
    </>
  );
}

/**
 * Fills the spots the live-site copies leave for the new site's own widgets (data-scl-slot): today the
 * MLS listings (Buying Buddy, replacing the WordPress site's iHomefinder).
 */
export function LiveSlots({ data }: { data: LiveSlotData }) {
  const [slots, setSlots] = useState<Slot[]>([]);
  useEffect(() => {
    // The spots are in the page's HTML, which exists only once this component has mounted.
    const frame = requestAnimationFrame(() =>
      setSlots(
        [...document.querySelectorAll<HTMLElement>("[data-scl-slot='idx']")].map((el) => ({
          el,
          widgets: (el.dataset.widgets ?? "results").split(",").filter((w): w is IdxWidget => w in IDX_SLOTS),
          hood: el.dataset.hood || undefined,
        })),
      ),
    );
    return () => cancelAnimationFrame(frame);
  }, []);
  return <>{slots.map((slot, i) => createPortal(<IdxSlot slot={slot} data={data} />, slot.el, `idx-${i}`))}</>;
}
