import type { Metadata, Viewport } from "next";
// Self-hosted fonts (no network call at build or run time)
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource/ibm-plex-serif/600.css";
import "@fontsource/ibm-plex-serif/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sunrise Family Clinic",
  description: "Book, change or cancel appointments at Sunrise Family Clinic (demo, fake data only)",
};

export const viewport: Viewport = { themeColor: "#0B4F55" };

// Runs before the page paints, so a saved "dark" choice never flashes light first.
const applySavedTheme = `try{if(localStorage.getItem("clinic-theme")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: applySavedTheme }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
