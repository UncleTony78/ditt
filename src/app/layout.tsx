import type { Metadata, Viewport } from "next";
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

// Applies the saved theme before first paint so there's no flash.
const themeScript = `try{var t=localStorage.getItem("ditt-theme");if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${head.variable} ${read.variable} ${type.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
