import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Courier_Prime, Libre_Franklin, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import "./prose.css";

const head = Libre_Franklin({ subsets: ["latin"], variable: "--f-head", weight: ["400", "500", "600", "700", "900"] });
const read = Source_Serif_4({ subsets: ["latin"], variable: "--f-read", style: ["normal", "italic"] });
const type = Courier_Prime({ subsets: ["latin"], variable: "--f-type", weight: ["400", "700"] });

export const metadata: Metadata = {
  title: { default: "DITT", template: "%s — DITT" },
  description: "Writing and images by anthony.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

/**
 * The reader's theme choice lives in a cookie, so the server renders the right
 * colours straight away: no script, no flash. Without a choice, the system setting wins.
 */
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const saved = (await cookies()).get("ditt-theme")?.value;
  const theme = saved === "dark" || saved === "light" ? saved : undefined;
  return (
    <html lang="en" data-theme={theme} className={`${head.variable} ${read.variable} ${type.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
