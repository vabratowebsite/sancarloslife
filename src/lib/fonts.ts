import { Bebas_Neue, Lato, Open_Sans, Oswald, Playfair_Display, Raleway } from "next/font/google";

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  display: "swap",
});

const lato = Lato({
  variable: "--font-lato",
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
});

const oswald = Oswald({
  variable: "--font-oswald",
  subsets: ["latin"],
  weight: ["500"],
  display: "swap",
});

// The WordPress site's fonts, used by the header, the footer and the pages copied from it
// (the `wp-look` class in globals.css): Open Sans for text, Bebas Neue for labels, menus and
// buttons, Raleway for page title banners. Headings use the "Book Antiqua" stack (system font).
const openSans = Open_Sans({
  variable: "--font-opensans",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  display: "swap",
});

const bebas = Bebas_Neue({
  variable: "--font-bebas",
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
});

const raleway = Raleway({
  variable: "--font-raleway",
  subsets: ["latin"],
  weight: ["500"],
  display: "swap",
});

export const fontVariables = `${playfair.variable} ${lato.variable} ${oswald.variable} ${openSans.variable} ${bebas.variable} ${raleway.variable}`;
