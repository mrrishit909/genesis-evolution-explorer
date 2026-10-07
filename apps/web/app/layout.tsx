import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GENESIS · the tree of life through time",
  description: "Interactive tree of life over 4.5 billion years: cited clades and dates, the Big Five extinctions, synthetic fossils on drifting continents, a museum mode.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#05070c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
