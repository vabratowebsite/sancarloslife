"use client";

import { useEffect } from "react";

/**
 * The live site's header sticks to the top and shrinks once the page scrolls (top bar folds away,
 * smaller logo). This flags <html data-stuck> past 60px; SiteHeader's classes do the rest.
 */
export function HeaderShrink() {
  useEffect(() => {
    const root = document.documentElement;
    const update = () => {
      if (window.scrollY > 60) root.dataset.stuck = "";
      else delete root.dataset.stuck;
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      delete root.dataset.stuck;
    };
  }, []);
  return null;
}
