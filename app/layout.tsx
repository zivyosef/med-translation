import type { Metadata, Viewport } from "next";
import { Heebo, Noto_Sans_Ethiopic } from "next/font/google";
import "./globals.css";

// גופנים: עברית + כתב געז (טיגרית ואמהרית)
const heebo = Heebo({ subsets: ["hebrew", "latin"], weight: ["400", "500", "700", "800"], variable: "--font-heebo" });
const ethiopic = Noto_Sans_Ethiopic({ subsets: ["ethiopic"], weight: ["400", "600", "700"], variable: "--font-ethiopic" });

export const metadata: Metadata = {
  title: "מילון רפואי: עברית, טיגרית, אמהרית",
  description: "מונחים רפואיים לצוות בעברית, טיגרית ואמהרית, שנבדקים על ידי מתורגמנים רפואיים",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "מילון רפואי" },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#2c5d6b", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl" className={`${heebo.variable} ${ethiopic.variable}`}>
      <body>{children}</body>
    </html>
  );
}
