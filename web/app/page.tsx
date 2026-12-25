import { Suspense } from "react";
import { teams } from "@/lib/match";
import { MatchApp } from "./components/MatchApp";

export default function Page() {
  return (
    <main className="match" style={{ "--home": teams.VAI.colour, "--away": teams.MEL.colour } as React.CSSProperties}>
      <Suspense>
        <MatchApp />
      </Suspense>
    </main>
  );
}
