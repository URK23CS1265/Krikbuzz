"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLive } from "@/lib/live";
import { teams } from "@/lib/match";
import { VoteScreen } from "../components/Screens";

/** The shared vote link and QR page. Predicting needs an account, which lives in the app. */
export function VoteView() {
  const { vote } = useLive();
  const closed = useSearchParams()?.get("state") === "closed";
  return (
    <div className="app centred">
      <VoteScreen closed={closed} signIn={() => location.assign("/?view=me")} />
      <p>{vote?.choice ? `You are backing ${teams[vote.choice].name}.` : "One tap, one vote."}</p>
      <Link href="/?view=today" className="text-btn">Watch the match</Link>
    </div>
  );
}
