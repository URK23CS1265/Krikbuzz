import Link from "next/link";
import { Suspense } from "react";
import { away, home } from "@/lib/match";
import { MatchView } from "../components/MatchView";

export default function Page() {
  return (
    <main className="phone match" style={{ "--home": home.colour, "--away": away.colour } as React.CSSProperties}>
      <Suspense>
        <MatchView />
      </Suspense>
      {/* No percentages here: they would be seen before voting. */}
      <section className="panel at-extra">
        <h2 className="mb-2">Who are you supporting today?</h2>
        <Link href="/vote" className="link-btn">Vote for your team</Link>
      </section>
    </main>
  );
}
