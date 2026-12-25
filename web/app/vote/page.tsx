import { Suspense } from "react";
import { VoteView } from "./VoteView";

export default function Page() {
  return (
    <main className="vote">
      <Suspense>
        <VoteView />
      </Suspense>
    </main>
  );
}
