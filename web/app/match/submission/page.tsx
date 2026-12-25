import { Suspense } from "react";
import { away, home } from "@/lib/match";
import { MatchView } from "../../components/MatchView";
import { SubmissionTabs } from "./SubmissionTabs";

export default function Page() {
  return (
    <main className="match" style={{ "--home": home.colour, "--away": away.colour } as React.CSSProperties}>
      <Suspense>
        {/* shortcut: AI commentary line and signup/login are not drawn yet */}
        <MatchView extra={{ id: "play", label: "Play" }}>
          <SubmissionTabs />
        </MatchView>
      </Suspense>
    </main>
  );
}
