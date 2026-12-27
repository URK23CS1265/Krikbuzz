import { Suspense } from "react";
import { teams } from "@/lib/match";
import { FanApp } from "./components/FanApp";

export default function Page() {
  return (
    <main className="match" style={{ "--home": teams.VAI.colour, "--away": teams.MEL.colour } as React.CSSProperties}>
      {/* Seen until the page's code arrives, so a slow phone never shows an empty screen. */}
      <Suspense fallback={<div className="app centred"><h1>Connecting to the match</h1></div>}>
        <FanApp />
      </Suspense>
    </main>
  );
}
