import type { Metadata } from "next";
import { Anek_Tamil } from "next/font/google";
import { cssVars } from "@/lib/theme";
import { Providers } from "./providers";
import "./globals.css";

const anek = Anek_Tamil({ variable: "--font-anek", subsets: ["latin", "tamil"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: "Krikbuzz Live",
  description: "A live cricket score that updates itself. Predict each over, chat with other fans and ask about the match.",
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
