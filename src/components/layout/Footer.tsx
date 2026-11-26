import Link from "next/link";

import { CookieSettingsButton } from "@/components/layout/CookieConsent";
import { wpImage } from "@/lib/divi/media";
import { legalLinks } from "@/lib/navigation";
import { telHref, type SiteSettings } from "@/lib/queries/settings";

/**
 * The WordPress site's footer, as it looks on sancarloslife.com: a pale teal photo background
 * under a double teal rule; logo, welcome text, contact lines, social icons and site search on
 * the left; Mark & Viv's photo and blurb; then four link columns. The legal links line at the
 * very bottom is ours (the old site had none; the cookie settings button needs a home).
 */
type Group = { title: string; links: { label: string; href: string }[] };
const COLUMNS: { heading: string; groups: Group[] }[] = [
  {
    heading: "About San Carlos",
    groups: [
      {
        title: "Introduction",
        links: [
          { label: "Welcome", href: "/about-san-carlos/" },
          { label: "Top Schools", href: "/about-san-carlos/#highrankingschools" },
          { label: "Quick Facts", href: "/about-san-carlos/#quickfacts" },
          { label: "History", href: "/history-of-san-carlos/" },
        ],
      },
      {
        title: "Explore the City",
        links: [
          { label: "Restaurants and Services", href: "/restaurants-and-services/" },
          { label: "Parks and Trails", href: "/parks-of-san-carlos/" },
          { label: "Attractions or Things to Do", href: "/attractions/" },
          { label: "Events and Activities", href: "/events-and-activities/" },
        ],
      },
    ],
  },
  {
    heading: "Real Estate",
    groups: [
      {
        title: "Buying A Home",
        links: [
          { label: "Homes for Sale", href: "/homes-for-sale-in-san-carlos-ca/" },
          { label: "Visit Open Houses", href: "/open-houses-in-san-carlos-ca/" },
          { label: "Cost Calculator", href: "/how-much-house-can-i-afford-mortgage-calculator/" },
        ],
      },
      {
        title: "Selling A Home",
        links: [
          { label: "House Appraisal", href: "/sell-my-house/" },
          { label: "Market Overview", href: "/san-carlos-ca-real-estate-market-trends/" },
        ],
      },
      {
        title: "Neighborhoods",
        links: [
          { label: "Alder Manor", href: "/alder-manor/" },
          { label: "Beverly Terrace", href: "/beverly-terrace/" },
          { label: "Clearfield Park", href: "/clearfield-park/" },
          { label: "Cordes", href: "/cordes/" },
          { label: "El Sereno", href: "/el-sereno/" },
          { label: "Howard Park", href: "/howard-park/" },
        ],
      },
    ],
  },
  {
    heading: "Whats On",
    groups: [
      {
        title: "Events",
        links: [
          { label: "Yearly Events", href: "/events-and-activities/" },
          { label: "Main Calendar", href: "/events/" },
          { label: "Post Your Event", href: "/events/submit/" },
        ],
      },
      {
        title: "Media",
        links: [
          { label: "Blog", href: "/san-carlos-life-blog/" },
          { label: "Videos", href: "/videos-of-san-carlos-ca/" },
          { label: "Gallery", href: "/gallery/" },
        ],
      },
    ],
  },
];

const ICONS: Record<string, { label: string; path: string }> = {
  facebook: { label: "Facebook", path: "M13.5 21v-7.5H16l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4c-.3 0-1.2-.1-2.2-.1-2.2 0-3.8 1.4-3.8 3.9v2.3H8v3h2.5V21h3z" },
  tiktok: { label: "TikTok", path: "M16.6 5.8A4.3 4.3 0 0 1 15.5 3h-3.1v12.4a2.6 2.6 0 1 1-1.8-2.5V9.7a5.7 5.7 0 1 0 4.9 5.7V9.1a7.3 7.3 0 0 0 4.3 1.4V7.4a4.3 4.3 0 0 1-3.2-1.6z" },
  instagram: { label: "Instagram", path: "M12 7.4a4.6 4.6 0 1 0 0 9.2 4.6 4.6 0 0 0 0-9.2zm0 7.6a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm5.9-7.8a1.1 1.1 0 1 1-2.2 0 1.1 1.1 0 0 1 2.2 0zM21 8.3c-.1-1.5-.4-2.8-1.5-3.8S17.2 3.1 15.7 3c-1.5-.1-6-.1-7.5 0-1.5.1-2.8.4-3.8 1.5S3.1 6.8 3 8.3c-.1 1.5-.1 6 0 7.5.1 1.5.4 2.8 1.5 3.8s2.3 1.4 3.8 1.5c1.5.1 6 .1 7.5 0 1.5-.1 2.8-.4 3.8-1.5s1.4-2.3 1.5-3.8c.1-1.5.1-6 0-7.5zm-2 9.1a3 3 0 0 1-1.7 1.7c-1.2.5-4 .4-5.3.4s-4.1.1-5.3-.4a3 3 0 0 1-1.7-1.7C4.5 16.2 4.6 13.4 4.6 12s-.1-4.2.4-5.3a3 3 0 0 1 1.7-1.7C7.9 4.5 10.7 4.6 12 4.6s4.1-.1 5.3.4a3 3 0 0 1 1.7 1.7c.5 1.2.4 4 .4 5.3s.1 4.2-.4 5.4z" },
  youtube: { label: "YouTube", path: "M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8zM10 15V9l5.2 3L10 15z" },
};

const heading = "font-label text-[24px] uppercase leading-none text-wp-black";

export function Footer({ settings }: { settings: SiteSettings }) {
  const year = new Date().getFullYear();
  return (
    <footer
      id="site-footer"
      className="wp-look border-t-[10px] border-double border-wp-double bg-wp-sky bg-cover bg-center text-wp-black"
      style={{ backgroundImage: `url(${wpImage("https://sancarloslife.com/wp-content/uploads/2022/08/Footer-Vabrato-Real-Estate-Lighter.jpg")})` }}
    >
      <div className="wp-row grid gap-x-[2.4%] py-[54px] text-wp-black min-[981px]:grid-cols-[1fr_2fr]">
        {/* Left column */}
        <div className="py-[31px]">
          <Link href="/" aria-label="San Carlos Life home" className="block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/wp/logo-footer.png" alt="San Carlos Life" width={342} height={71} className="h-auto w-full max-w-[342px]" />
          </Link>
          <div className="mt-4 space-y-3.5">
            <p>
              Welcome to San Carlos Life, a site about all things San Carlos, California. This is meant to be a guide about this beautiful
              town, its many amenities and activities plus all life has to offer its residents and visitors. Come and have a look around
              and let us know if anything is missing from this site.
            </p>
            <p>
              <strong className="text-black">Call</strong> |{" "}
              <a href={telHref(settings.phone)} className="font-semibold text-black hover:underline">
                {settings.phone}
              </a>
            </p>
            <p>
              <strong className="text-black">Visit</strong> |{" "}
              <a href="https://maps.app.goo.gl/3T18YNEhsnqc2MWS7" rel="noopener" target="_blank" className="font-semibold text-black hover:underline">
                Google Maps
              </a>
            </p>
            <p>
              <strong className="text-black">Email</strong> |{" "}
              <a href={`mailto:${settings.email}`} className="font-semibold text-black hover:underline">
                {settings.email.replace("@", " (at) ")}
              </a>
            </p>
          </div>
          <ul className="mt-4 flex gap-2" aria-label="Social media">
            {settings.social.map((s) => {
              const icon = ICONS[s.platform];
              if (!icon) return null;
              return (
                <li key={s.url}>
                  <a href={s.url} rel="noopener" target="_blank" aria-label={`San Carlos Life on ${icon.label}`} className="flex size-8 items-center justify-center rounded-[3px] bg-wp-cyan text-white hover:opacity-85">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d={icon.path} />
                    </svg>
                  </a>
                </li>
              );
            })}
          </ul>
          <p id="search" className={`${heading} mt-[49px]`}>Search this website</p>
          <form action="/search/" method="get" role="search" className="mt-4 flex">
            <label htmlFor="footer-search" className="sr-only">
              Search for
            </label>
            <input id="footer-search" name="q" type="search" placeholder="Search" className="h-[39px] min-w-0 flex-1 bg-white px-2.5 text-[14px] text-wp-gray placeholder:text-wp-gray" />
            <button type="submit" className="h-[39px] bg-wp-link px-2.5 text-[14px] font-semibold text-white hover:opacity-90">
              Search
            </button>
          </form>
        </div>

        {/* Right: Mark & Viv, then the link columns */}
        <div>
          <div className="grid gap-x-[4%] gap-y-6 py-[31px] min-[981px]:grid-cols-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={wpImage("https://sancarloslife.com/wp-content/uploads/2022/08/mark-martinho-and-viv-kelvin-of-vabrato-real-estate-services-4.jpg")}
              alt="Mark Martinho and Viv Kelvin of Vabrato Real Estate Services"
              loading="lazy"
              width={1200}
              height={900}
              className="h-auto w-full"
            />
            <div>
              <p className={heading}>About Mark &amp; Viv</p>
              <p className="mt-[9px]">
                Viv and Mark are the owners of Vabrato Real Estate, a local brokerage serving home buyers and sellers for over 15 years. They
                are intimately familiar with all of San Carlos, from its flats to its rolling hills and canyons. If you’re looking to buy or
                sell a home in San Carlos, they are your local experts.
              </p>
              <Link
                href="/one-of-the-best-realtor-teams-in-san-carlos-ca/"
                className="mt-4 inline-block rounded-[3px] bg-wp-teal px-5 py-[14px] font-label text-[20px] uppercase leading-[34px] text-white hover:opacity-90"
              >
                Get to know Viv and Mark
              </Link>
            </div>
          </div>
          <div className="grid gap-x-[5.5%] gap-y-8 py-[30px] min-[981px]:grid-cols-3">
            {COLUMNS.map((col) => (
              <nav key={col.heading} aria-label={col.heading}>
                <p className={`${heading} mb-[23px]`}>{col.heading}</p>
                <div className="space-y-6">
                  {col.groups.map((g) => (
                    <div key={g.title}>
                      <p className="pb-3.5 font-bold text-black">{g.title}</p>
                      <ul className="space-y-[14px]">
                        {g.links.map((l) => (
                          <li key={l.href + l.label}>
                            <Link href={l.href} className="inline-block min-h-6 text-black hover:underline">
                              {l.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </nav>
            ))}
          </div>
        </div>
      </div>
      <div className="border-t border-black/10 py-3 text-center text-[12px] text-wp-ink">
        <p className="wp-row">
          © {year} Vabrato Real Estate
          {legalLinks.map((l) => (
            <span key={l.href}>
              {" · "}
              <Link href={l.href} className="text-wp-ink hover:underline">
                {l.label}
              </Link>
            </span>
          ))}
          {process.env.NEXT_PUBLIC_GA_ID && (
            <>
              {" · "}
              <CookieSettingsButton className="text-wp-ink hover:underline" />
            </>
          )}
        </p>
        {settings.footerNote && <p className="wp-row mt-2 whitespace-pre-line">{settings.footerNote}</p>}
      </div>
    </footer>
  );
}
