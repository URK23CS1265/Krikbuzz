"use client";
import { createTheme, defaultLightTheme, ThemeProvider } from "@openuidev/react-ui/ThemeProvider";
import { color } from "@/lib/theme";

// OpenUI bakes "Inter" into each text token, so swap the family in all of them.
const fonts = Object.fromEntries(
  Object.entries(defaultLightTheme)
    .filter(([, v]) => typeof v === "string" && v.includes("Inter"))
    .map(([k, v]) => [k, (v as string).replace(/["']?Inter["']?/, "var(--font-anek)")]),
);
const night = createTheme({ ...fonts, background: color.night, foreground: "#131c30", interactiveAccentDefault: color.text, interactiveAccentHover: "#ffffff", interactiveAccentPressed: "#cfd8ea", textAccentPrimary: color.ink });
const day = createTheme({ ...fonts, background: color.page, foreground: "#ffffff", textNeutralPrimary: color.ink, interactiveAccentDefault: color.ink, interactiveAccentHover: "#22335c", interactiveAccentPressed: "#0c1529" });

export function Providers({ children }: { children: React.ReactNode }) {
  return <ThemeProvider mode="dark" lightTheme={day} darkTheme={night}>{children}</ThemeProvider>;
}

/** The scorer works outdoors in sunlight, so that one page stays bright. */
export function Daylight({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider mode="light" lightTheme={day}>
      <div className="daylight">{children}</div>
    </ThemeProvider>
  );
}
