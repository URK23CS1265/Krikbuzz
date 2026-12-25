import { Suspense } from "react";
import { MatchView } from "../../components/MatchView";
import { SubmissionTabs } from "./SubmissionTabs";

export default function Page() {
  return (
    <main className="phone match with-tabs">
      <Suspense>
        <MatchView />
      </Suspense>
      {/* shortcut: AI commentary line and signup/login are not drawn yet */}
      <section className="panel at-extra">
        <SubmissionTabs />
      </section>
    </main>
  );
}
