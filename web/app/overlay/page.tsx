import { Suspense } from "react";
import { OverlayView } from "./OverlayView";

export default function Page() {
  return (
    <Suspense>
      <OverlayView />
    </Suspense>
  );
}
