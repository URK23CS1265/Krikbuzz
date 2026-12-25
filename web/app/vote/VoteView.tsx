"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { away, home, votes } from "@/lib/match";
import { SupportBar } from "../components/cricket";

export function VoteView() {
  const state = useSearchParams().get("state");
  const [choice, setChoice] = useState<"home" | "away">();
  const [choosing, setChoosing] = useState(true);
  const [updated, setUpdated] = useState(false);
  const closed = state === "closed";
  const base = state === "zero" ? { home: 0, away: 0 } : votes;
  const counts = { home: base.home + (choice === "home" ? 1 : 0), away: base.away + (choice === "away" ? 1 : 0) };
  const teams = { home, away };

  const vote = (side: "home" | "away") => {
    setUpdated(choice !== undefined && choice !== side);
    setChoice(side);
    setChoosing(false);
  };

  return (
    <>
      <h1 className="ask">{closed ? "Fan support: final" : choosing ? "Who are you supporting today?" : "Fan support"}</h1>

      {closed ? (
        <p>Voting has closed. Thanks for taking part.</p>
      ) : choosing ? (
        // Equal size, no percentages: choose before seeing what others picked.
        <div className="faceoff grid">
          {(["home", "away"] as const).map((side) => (
            <button key={side} className="team-btn" style={{ "--team": teams[side].colour } as React.CSSProperties} aria-pressed={choice === side} onClick={() => vote(side)}>
              {teams[side].name}
            </button>
          ))}
          {state === "zero" && <p className="text-quiet">Voting open.</p>}
        </div>
      ) : (
        <p className="panel font-semibold" role="status">
          {updated ? "Vote updated. " : ""}Your vote for {teams[choice!].name} has been counted.
        </p>
      )}

      {(closed || !choosing) && (
        <section className="panel">
          <SupportBar homeVotes={counts.home} awayVotes={counts.away} />
        </section>
      )}

      <Link href="/match" className="link-btn">Back to the match</Link>
      {!closed && !choosing && <Button variant="tertiary" onClick={() => setChoosing(true)}>Change my vote</Button>}
    </>
  );
}
