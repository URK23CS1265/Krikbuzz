import { Suspense } from "react";
import { VoteView } from "./VoteView";

export default function Page() {
  return (
    <main>
      <Suspense>
        <VoteView />
      </Suspense>
    </main>
  );
}
