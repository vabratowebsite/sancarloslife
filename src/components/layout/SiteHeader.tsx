import Link from "next/link";

import { mainNav } from "@/lib/navigation";
import { telHref, type SiteSettings } from "@/lib/queries/settings";

import { HeaderShrink } from "./HeaderShrink";
import { MobileNav } from "./MobileNav";

/**
 * The WordPress site's header, as it looks on sancarloslife.com: a dark teal bar with phone,
 * email, Subscribe and social links, the logo centered on white, and the menu centered under it
 * in Bebas Neue with dropdowns. Below 981px (Divi's breakpoint) it becomes logo + menu button.
 */
export function SiteHeader({ settings }: { settings: SiteSettings }) {
  const social = (name: string) => settings.social.find((s) => s.platform === name)?.url;
  const facebook = social("facebook");
  const instagram = social("instagram");
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-button focus:bg-white focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <header id="site-header" className="wp-look sticky top-0 z-40 border-t-[7px] border-wp-sea bg-white shadow-[0_11px_18px_-6px_rgb(0_0_0/30%)] min-[981px]:border-t-0 [html[data-stuck]_&]:min-[981px]:border-t-[7px]">
        <HeaderShrink />
        {/* Top bar (desktop only, as on the live site) */}
        <div className="hidden bg-wp-teal min-[981px]:block [html[data-stuck]_&]:!hidden">
          <div className="wp-row flex h-[47px] items-center justify-between font-label text-[20px] uppercase leading-none text-white">
            <ul className="flex items-center gap-7">
              <li>
                <a href={telHref(settings.phone)} className="inline-flex min-h-6 items-center gap-1.5 text-white hover:opacity-80">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/images/wp/icon-phone.png" alt="" width={21} height={21} />
                  {settings.phone}
                </a>
              </li>
              <li>
                <a href={`mailto:${settings.email}`} className="inline-flex min-h-6 items-center gap-1.5 text-white hover:opacity-80">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/images/wp/icon-mail.png" alt="" width={21} height={21} />
                  Message Us
                </a>
              </li>
            </ul>
            <ul className="flex items-center gap-5">
              <li>
                <Link href="/subscribe/" className="inline-flex min-h-6 items-center text-white hover:opacity-80">
                  Subscribe
                </Link>
              </li>
              {facebook ? (
                <li>
                  <a href={facebook} rel="noopener" target="_blank" className="inline-flex size-6 items-center justify-center hover:opacity-80">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/images/wp/icon-facebook.png" alt="San Carlos Life on Facebook" width={21} height={21} />
                  </a>
                </li>
              ) : null}
              {instagram ? (
                <li>
                  <a href={instagram} rel="noopener" target="_blank" className="inline-flex size-6 items-center justify-center hover:opacity-80">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/images/wp/icon-instagram.png" alt="San Carlos Life on Instagram" width={21} height={21} />
                  </a>
                </li>
              ) : null}
            </ul>
          </div>
        </div>

        {/* Desktop: logo centered, menu under it */}
        <div className="hidden pt-2.5 pb-2.5 min-[981px]:block">
          <div className="wp-row flex flex-col items-center">
            <Link href="/" className="block" aria-label="San Carlos Life home">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/wp/logo-header.png" alt="San Carlos Life, by Vabrato Real Estate" width={240} height={50} className="h-[50px] w-[240px] transition-all [html[data-stuck]_&]:h-[32px] [html[data-stuck]_&]:w-[153px]" />
            </Link>
            <nav aria-label="Main">
              <ul className="mt-[13px] flex flex-wrap items-center justify-center font-label text-[20px] uppercase leading-none tracking-[0.2px]">
                {mainNav.map((item) => (
                  <li key={item.href} className="group relative">
                    <Link
                      href={item.href}
                      className="inline-flex items-center gap-1 pt-[31px] pb-[11px] pr-5 text-black/60 [html[data-stuck]_&]:pt-[16px] transition hover:text-black/90"
                    >
                      {item.label}
                      {item.children ? (
                        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="mt-px">
                          <path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
                        </svg>
                      ) : null}
                    </Link>
                    {item.children ? (
                      <ul className="invisible absolute left-[-10px] top-full z-40 w-60 border-t-[3px] border-wp-mint bg-white px-[5px] py-5 text-left opacity-0 shadow-[0_2px_5px_rgb(0_0_0/10%)] transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                        {item.children.map((child) => (
                          <li key={child.href + child.label}>
                            <Link
                              href={child.href}
                              className="block border-b border-wp-hair px-[5px] py-[7px] text-[16px] capitalize text-black/60 hover:bg-black/[0.03] hover:text-black/90"
                            >
                              {child.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
                <li>
                  <Link href="/search/" aria-label="Search" className="inline-flex size-11 items-center justify-center pt-5 text-wp-link hover:opacity-80">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true">
                      <circle cx="10" cy="10" r="6.5" />
                      <path d="m15 15 6 6" />
                    </svg>
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
        </div>

        {/* Below 981px: logo and the menu button */}
        <div className="wp-row flex items-center justify-between py-4 min-[981px]:hidden">
          <Link href="/" aria-label="San Carlos Life home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/wp/logo-header.png" alt="San Carlos Life, by Vabrato Real Estate" width={240} height={50} className="h-auto w-[min(240px,60vw)]" />
          </Link>
          <MobileNav settings={settings} />
        </div>
      </header>
    </>
  );
}
