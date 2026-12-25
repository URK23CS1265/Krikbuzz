"use client";
import { createTheme, defaultLightTheme, ThemeProvider } from "@openuidev/react-ui/ThemeProvider";
import { color } from "@/lib/theme";

// OpenUI bakes "Inter" into each text token, so swap the family in all of them.
const fonts = Object.fromEntries(
  Object.entries(defaultLightTheme)
    .filter(([, v]) => typeof v === "string" && v.includes("Inter"))
    .map(([k, v]) => [k, (v as string).replace(/["']?Inter["']?/, "var(--font-anek)")]),
);

const theme = createTheme({
  ...fonts,
  background: color.page,
  foreground: color.card,
  textNeutralPrimary: color.ink,
  textNeutralSecondary: color.quiet,
  interactiveAccentDefault: color.ink,
  interactiveAccentHover: "#22335c",
  interactiveAccentPressed: "#0c1529",
});

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider mode="light" lightTheme={theme}>
      {children}
    </ThemeProvider>
  );
}
