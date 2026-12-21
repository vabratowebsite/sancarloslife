"use client";

import { useEffect } from "react";

import { requestGuide, submitContact, submitPhoto, submitSubscribe } from "@/app/(site)/_actions/forms";
import type { FormState } from "@/lib/forms/server";

import { mapLiveForm, type LiveFormHandler } from "./liveFormMap";

const HANDLERS: Record<LiveFormHandler, (s: FormState, d: FormData) => Promise<FormState>> = {
  guide: requestGuide,
  photo: submitPhoto,
  contact: submitContact,
  subscribe: submitSubscribe,
};

// Cloudflare's documented test site key (always passes); used until a real key is set.
const TEST_SITE_KEY = "1x00000000000000000000AA";

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  getResponse: (id: string) => string | undefined;
  reset: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let turnstileReady: Promise<Turnstile> | null = null;
function loadTurnstile(): Promise<Turnstile> {
  turnstileReady ??= new Promise((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")));
    s.onerror = () => reject(new Error("turnstile"));
    document.head.appendChild(s);
  });
  return turnstileReady;
}

function showMessage(form: HTMLFormElement, state: FormState) {
  form.querySelector(".scl-form-message")?.remove();
  const box = document.createElement("div");
  box.className = `scl-form-message ${state.ok ? "gform_confirmation_message scl-form-ok" : "gform_validation_errors scl-form-error"}`;
  box.setAttribute("role", state.ok ? "status" : "alert");
  box.tabIndex = -1;
  const p = document.createElement("p");
  p.textContent = state.message ?? (state.ok ? "Thank you!" : "Please check the form and try again.");
  box.appendChild(p);
  if (!state.ok && state.errors) {
    const ul = document.createElement("ul");
    for (const msg of new Set(Object.values(state.errors))) {
      const li = document.createElement("li");
      li.textContent = msg;
      ul.appendChild(li);
    }
    box.appendChild(ul);
  }
  if (state.ok) form.replaceWith(box);
  else form.prepend(box);
  box.focus();
}

/** Sends the live-site forms (copied with their look) to the new site's form handlers, with Turnstile. */
export function LiveForms() {
  useEffect(() => {
    const forms = [...document.querySelectorAll<HTMLFormElement>("form[data-scl-form]")];
    if (!forms.length) return;
    const widgets = new Map<HTMLFormElement, string>();
    loadTurnstile()
      .then((t) => {
        for (const form of forms) {
          const holder = document.createElement("div");
          holder.className = "scl-turnstile";
          // Just above the submit button (Gravity Forms keeps it in .gform_footer).
          const submits = form.querySelectorAll('[type="submit"]');
          const footer = form.querySelector(".gform_footer") ?? submits[submits.length - 1]?.parentElement;
          if (footer && footer !== form && form.contains(footer)) footer.before(holder);
          else form.appendChild(holder);
          widgets.set(
            form,
            t.render(holder, { sitekey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || TEST_SITE_KEY, size: "flexible", appearance: "interaction-only" }),
          );
        }
      })
      .catch(() => {});
    const onSubmit = async (e: SubmitEvent) => {
      const form = e.target instanceof HTMLFormElement ? e.target : null;
      const mapped = form?.dataset.sclForm ? mapLiveForm(form.dataset.sclForm, form) : null;
      if (!form || !mapped) return;
      e.preventDefault();
      const fd = new FormData();
      for (const [k, v] of Object.entries(mapped.data)) if (v !== undefined && v !== "") fd.append(k, v);
      const id = widgets.get(form);
      const token = id && window.turnstile ? window.turnstile.getResponse(id) : undefined;
      if (token) fd.append("cf-turnstile-response", token);
      const buttons = [...form.querySelectorAll<HTMLButtonElement | HTMLInputElement>('[type="submit"]')];
      buttons.forEach((b) => (b.disabled = true));
      form.setAttribute("aria-busy", "true");
      try {
        showMessage(form, await HANDLERS[mapped.handler]({ ok: false }, fd));
      } catch {
        showMessage(form, { ok: false, message: "Something went wrong. Please try again, or email hello@sancarloslife.com." });
      } finally {
        buttons.forEach((b) => (b.disabled = false));
        form.removeAttribute("aria-busy");
        if (id && window.turnstile) window.turnstile.reset(id);
      }
    };
    document.addEventListener("submit", onSubmit);
    return () => document.removeEventListener("submit", onSubmit);
  }, []);
  return null;
}
