import type { Metadata } from "next";
import "./studio.css";

export const metadata: Metadata = {
  title: { default: "Studio", template: "%s — DITT Studio" },
  robots: { index: false, follow: false },
};

export default function StudioRoot({ children }: { children: React.ReactNode }) {
  return <div className="studio">{children}</div>;
}
