import { getLiveSnapshot } from "@/lib/live/snapshot";
import { absolute } from "@/lib/seo";

/**
 * /llms.txt (llmstxt.org): a short, plain guide to the site for AI assistants and answer engines, so they
 * can find and cite the right page. Page names and descriptions come from the pages themselves.
 */
const SECTIONS: { heading: string; slugs: string[] }[] = [
  { heading: "About San Carlos", slugs: ["about-san-carlos", "history-of-san-carlos", "explore-the-city", "san-carlos-centennial-2025-celebrating-100-years"] },
  { heading: "Neighborhoods", slugs: ["the-neighborhood", "alder-manor", "beverly-terrace", "clearfield-park", "cordes", "el-sereno", "howard-park"] },
  { heading: "Things to do", slugs: ["events-and-activities", "hometown-days", "attractions", "parks-of-san-carlos", "restaurants-and-services", "restaurants-and-services__all-restaurants", "restaurants-and-services__all-shops-services", "gallery", "videos-of-san-carlos-ca"] },
  { heading: "Real estate", slugs: ["san-carlos-ca-real-estate-and-homes-for-sale", "homes-for-sale-in-san-carlos-ca", "open-houses-in-san-carlos-ca", "san-carlos-ca-real-estate-market-trends", "buyers-and-sellers-guides", "the-san-carlos-seller-guide", "sell-my-house", "how-much-house-can-i-afford-mortgage-calculator", "one-of-the-best-realtor-teams-in-san-carlos-ca"] },
  { heading: "News", slugs: ["san-carlos-life-blog"] },
];

export const revalidate = 86400;

export async function GET() {
  const lines = [
    "# San Carlos Life",
    "",
    "> Community guide to San Carlos, California (the \"City of Good Living\"): neighborhoods, history, events, parks, restaurants and shops, local news, and San Carlos real estate. Published by the Vabrato real estate team (Viv Kelvin and Mark Martinho).",
    "",
  ];
  for (const section of SECTIONS) {
    lines.push(`## ${section.heading}`, "");
    for (const slug of section.slugs) {
      const page = await getLiveSnapshot(slug);
      if (!page) continue;
      const name = (page.meta?.name || page.title).replace(/\s*[|–-]\s*San Carlos Life.*$/i, "");
      const desc = page.meta?.description?.replace(/\s+/g, " ").replace(/[\s,–-]+$/, "").trim();
      lines.push(`- [${name}](${absolute(page.path)})${desc ? `: ${desc}` : ""}`);
    }
    lines.push("");
  }
  lines.push("## Optional", "", `- [Latest posts (RSS)](${absolute("/feed/")})`, `- [Every page (sitemap)](${absolute("/sitemap.xml")})`, `- [Contact](${absolute("/contact-us/")})`, "");
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
