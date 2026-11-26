import type { DiviLayout } from "@/components/divi/DiviPage";

import about_san_carlos from "@/content/divi/about-san-carlos.json";
import alder_manor from "@/content/divi/alder-manor.json";
import attractions from "@/content/divi/attractions.json";
import beverly_terrace from "@/content/divi/beverly-terrace.json";
import buyers_and_sellers_guides from "@/content/divi/buyers-and-sellers-guides.json";
import clearfield_park from "@/content/divi/clearfield-park.json";
import cordes from "@/content/divi/cordes.json";
import el_sereno from "@/content/divi/el-sereno.json";
import events_and_activities from "@/content/divi/events-and-activities.json";
import gallery from "@/content/divi/gallery.json";
import history_of_san_carlos from "@/content/divi/history-of-san-carlos.json";
import home from "@/content/divi/home.json";
import homes_for_sale_in_san_carlos_ca from "@/content/divi/homes-for-sale-in-san-carlos-ca.json";
import hometown_days from "@/content/divi/hometown-days.json";
import how_much_house_can_i_afford_mortgage_calculator from "@/content/divi/how-much-house-can-i-afford-mortgage-calculator.json";
import howard_park from "@/content/divi/howard-park.json";
import living_guide from "@/content/divi/living-in-san-carlos-ca-the-complete-guide.json";
import one_of_the_best_realtor_teams_in_san_carlos_ca from "@/content/divi/one-of-the-best-realtor-teams-in-san-carlos-ca.json";
import open_houses_in_san_carlos_ca from "@/content/divi/open-houses-in-san-carlos-ca.json";
import parks_of_san_carlos from "@/content/divi/parks-of-san-carlos.json";
import restaurants_and_services from "@/content/divi/restaurants-and-services.json";
import san_carlos_ca_real_estate_and_homes_for_sale from "@/content/divi/san-carlos-ca-real-estate-and-homes-for-sale.json";
import san_carlos_ca_real_estate_market_trends from "@/content/divi/san-carlos-ca-real-estate-market-trends.json";
import san_carlos_centennial_2025_celebrating_100_years from "@/content/divi/san-carlos-centennial-2025-celebrating-100-years.json";
import san_carlos_life_blog from "@/content/divi/san-carlos-life-blog.json";
import sell_my_house from "@/content/divi/sell-my-house.json";
import the_neighborhood from "@/content/divi/the-neighborhood.json";
import videos_of_san_carlos_ca from "@/content/divi/videos-of-san-carlos-ca.json";

/** Pages rendered from their WordPress layout (scripts/migrate/95-divi-layouts.py), plus the
 * Living in San Carlos guide written in the same format (scripts/content/living-guide.py).
 * "home" is the front page (/). Every page in the main menu and its submenus is here, except the
 * community calendar and Submit an Event, which are app pages. */
const LAYOUTS: Record<string, unknown> = {
  "about-san-carlos": about_san_carlos,
  "alder-manor": alder_manor,
  "attractions": attractions,
  "beverly-terrace": beverly_terrace,
  "buyers-and-sellers-guides": buyers_and_sellers_guides,
  "clearfield-park": clearfield_park,
  "cordes": cordes,
  "el-sereno": el_sereno,
  "events-and-activities": events_and_activities,
  "gallery": gallery,
  "history-of-san-carlos": history_of_san_carlos,
  "home": home,
  "homes-for-sale-in-san-carlos-ca": homes_for_sale_in_san_carlos_ca,
  "hometown-days": hometown_days,
  "how-much-house-can-i-afford-mortgage-calculator": how_much_house_can_i_afford_mortgage_calculator,
  "howard-park": howard_park,
  "living-in-san-carlos-ca-the-complete-guide": living_guide,
  "one-of-the-best-realtor-teams-in-san-carlos-ca": one_of_the_best_realtor_teams_in_san_carlos_ca,
  "open-houses-in-san-carlos-ca": open_houses_in_san_carlos_ca,
  "parks-of-san-carlos": parks_of_san_carlos,
  "restaurants-and-services": restaurants_and_services,
  "san-carlos-ca-real-estate-and-homes-for-sale": san_carlos_ca_real_estate_and_homes_for_sale,
  "san-carlos-ca-real-estate-market-trends": san_carlos_ca_real_estate_market_trends,
  "san-carlos-centennial-2025-celebrating-100-years": san_carlos_centennial_2025_celebrating_100_years,
  "san-carlos-life-blog": san_carlos_life_blog,
  "sell-my-house": sell_my_house,
  "the-neighborhood": the_neighborhood,
  "videos-of-san-carlos-ca": videos_of_san_carlos_ca,
};

export function diviLayout(slug: string): DiviLayout | null {
  return (LAYOUTS[slug] as DiviLayout | undefined) ?? null;
}
