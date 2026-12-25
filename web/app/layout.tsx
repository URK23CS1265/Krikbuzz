import type { Metadata } from "next";
import { Anek_Tamil } from "next/font/google";
import { cssVars } from "@/lib/theme";
import { Providers } from "./providers";
import "./globals.css";

const anek = Anek_Tamil({ variable: "--font-anek", subsets: ["latin", "tamil"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: "Krikbuzz design",
  description: "Design prototype with sample data",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={anek.variable} style={cssVars as React.CSSProperties}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
