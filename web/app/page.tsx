import Link from "next/link";

const screens: [string, string, [string, string][]][] = [
  ["Fan match page", "/match", [["Score delayed", "/match?status=delayed"], ["Offline", "/match?status=offline"], ["Match paused", "/match?status=paused"], ["Reconnecting", "/match?status=reconnecting"], ["Innings break", "/match?status=break"]]],
  ["Submission match page", "/match/submission", []],
  ["Scorer", "/score", []],
  ["Fan Support voting", "/vote", [["No votes yet", "/vote?state=zero"], ["Voting closed", "/vote?state=closed"]]],
  ["Broadcast overlay (1920×1080)", "/overlay", [["Support revealed", "/overlay?support=shown"], ["Four", "/overlay?play=four"], ["Six", "/overlay?play=six"], ["Out", "/overlay?play=out"]]],
  ["Creator controls", "/studio", []],
];

// The overlay makes the whole page transparent, so it needs a full page load or that style stays behind.
function To({ href, children }: { href: string; children: string }) {
  const Tag = href.startsWith("/overlay") ? "a" : Link;
  return <Tag href={href} className="underline">{children}</Tag>;
}

export default function Home() {
  return (
    <main className="backdrop"><div className="phone home">
      <h1>Krikbuzz screens</h1>
      <p className="text-quiet">Design prototype. Teams, players, scores and votes are sample data. Balls you score stay in this browser and show on every open screen.</p>
      {screens.map(([name, href, states]) => (
        <section key={href} className="panel">
          <h2><To href={href}>{name}</To></h2>
          {states.length > 0 && (
            <p className="mt-1 flex flex-wrap gap-x-4 text-quiet">
              {states.map(([label, to]) => <To key={to} href={to}>{label}</To>)}
            </p>
          )}
        </section>
      ))}
    </div></main>
  );
}
