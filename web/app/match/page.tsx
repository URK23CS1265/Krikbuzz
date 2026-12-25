import { Suspense } from "react";
import { away, home } from "@/lib/match";
import { MatchView } from "../components/MatchView";

export default function Page() {
  return (
    <main className="match" style={{ "--home": home.colour, "--away": away.colour } as React.CSSProperties}>
      <Suspense>
        <MatchView extra={{ id: "vote", label: "Vote", href: "/vote" }} />
      </Suspense>
    </main>
  );
}
