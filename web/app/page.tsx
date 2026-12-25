import { Suspense } from "react";
import { teams } from "@/lib/match";
import { MatchApp } from "./components/MatchApp";
import { Scenery } from "./components/Scenery";

export default function Page() {
  return (
    <main className="match" style={{ "--home": teams.VAI.colour, "--away": teams.MEL.colour } as React.CSSProperties}>
      {/* Seen until the page's code arrives, so a slow phone never shows an empty screen. */}
      <Suspense fallback={<><Scenery live={false} moment={null} quiet={false} /><div className="live center"><h1>Connecting to the match</h1></div></>}>
        <MatchApp />
      </Suspense>
    </main>
  );
}
