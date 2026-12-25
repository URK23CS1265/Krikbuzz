import { test } from "node:test";
import assert from "node:assert/strict";
import { ballNumber, byOver, chase, eligibleBowlers, momentOf, numbered, oversPlain, oversText, runRate, share, summarize, type Ball } from "./cricket.ts";
import { rope, ropeMarks } from "./rope.ts";
import { balls, battingOrder, bowlerNames, lastSeenIndex, target, votes } from "./match.ts";

test("sample chase: every screen's numbers", () => {
  const now = summarize(balls, battingOrder, target);
  assert.deepEqual([now.runs, now.wickets, now.legal], [149, 7, 108]);
  assert.deepEqual([now.need, now.ballsLeft], [42, 12]);
  const before = summarize(balls.slice(0, lastSeenIndex), battingOrder, target);
  assert.deepEqual([before.runs, before.wickets], [136, 4]);
  // batter runs + extras = team total
  const bat = now.batters.reduce((n, b) => n + b.runs, 0);
  const extras = balls.filter((b) => b.extra).reduce((n, b) => n + b.runs, 0);
  assert.equal(bat + extras, now.runs);
});

test("last wicket is the latest one, not the last in batting order", () => {
  const ball = (seq: number, runs: number, wicket?: Ball["wicket"]): Ball => ({ seq, runs, wicket, bowler: "x" });
  // c comes in for a, then b (the earlier name) is out after c arrived
  const s = summarize([ball(1, 0, "Bowled"), ball(2, 1), ball(3, 0, "Caught")], ["a", "b", "c", "d"]);
  assert.equal(s.lastOut?.name, "b");
});

test("overs, rates and vote share", () => {
  assert.equal(oversText(118), "19.4");
  assert.equal(oversPlain(108), "18 of 20 overs");
  assert.equal(oversPlain(7), "1 over and 1 ball of 20 overs");
  assert.equal(ballNumber(102), "16.6");
  assert.equal(ballNumber(103), "17.1");
  assert.equal(runRate(10, 0), 0);
  assert.deepEqual(share(851, 397), [68, 32]);
  assert.deepEqual(share(1, 7), [13, 87]);
  assert.equal(share(0, 0), null);
  assert.equal(share(votes.home, votes.away)![0] + share(votes.home, votes.away)![1], 100);
});

test("wides do not advance the over, no-ball gives a free hit, strike rotates", () => {
  const ball = (seq: number, runs: number, extra?: Ball["extra"]): Ball => ({ seq, runs, extra, bowler: "x" });
  const wide = summarize([ball(1, 1, "wd")], ["a", "b"]);
  assert.deepEqual([wide.runs, wide.legal, wide.striker.name, wide.striker.balls], [1, 0, "a", 0]);
  assert.equal(summarize([ball(1, 1, "nb")], ["a", "b"]).freeHit, true);
  assert.equal(summarize([ball(1, 1)], ["a", "b"]).striker.name, "b");
  const over = [0, 0, 0, 0, 0, 1].map((r, i) => ball(i + 1, r));
  assert.equal(summarize(over, ["a", "b"]).striker.name, "a"); // odd run then end of over
});

test("chase words and tones: behind, won, lost, tied", () => {
  const ball = (seq: number, runs: number): Ball => ({ seq, runs, bowler: "x" });
  const sixes = (n: number) => Array.from({ length: n }, (_, i) => ball(i + 1, 6));
  const at = (n: number, goal: number, ended = false) => chase(summarize(sixes(n), ["a", "b"], goal), "Team", ended);
  assert.deepEqual(chase(summarize(balls, battingOrder, target), "Team"), { text: "Far behind", tone: "bad" });
  assert.deepEqual(at(2, 100), { text: "Ahead", tone: "good" });
  assert.deepEqual(at(2, 12), { text: "Team won by 10 wickets", tone: "good" });
  assert.deepEqual(at(2, 13, true), { text: "Match tied", tone: "warn" });
  assert.deepEqual(at(2, 14, true), { text: "Team lost by 1 run", tone: "bad" });
  assert.deepEqual(at(0, 14), { text: "Chase starts now", tone: "warn" });
});

test("only batter fours, sixes and wickets animate; bowlers follow the over limits", () => {
  const b = { seq: 1, bowler: "x" };
  assert.equal(momentOf({ ...b, runs: 4 }), "four");
  assert.equal(momentOf({ ...b, runs: 6 }), "six");
  assert.equal(momentOf({ ...b, runs: 0, wicket: "Bowled" }), "out");
  assert.equal(momentOf({ ...b, runs: 4, extra: "b" }), undefined);
  assert.deepEqual(eligibleBowlers(balls, bowlerNames), ["Saravanan", "Imran"]);
  // A wide at the start of a new over must not block the bowler who is on.
  assert.ok(eligibleBowlers([...balls, { seq: 200, bowler: "Imran", runs: 1, extra: "wd" }], bowlerNames).includes("Imran"));
});

test("innings wall: overs, their totals and ball numbers", () => {
  const overs = byOver(balls);
  assert.equal(overs.length, 18);
  assert.deepEqual([overs[16], overs[17]].map((o) => o.reduce((n, b) => n + b.runs, 0)), [6, 7]);
  assert.equal(overs[17].length, 7); // six legal balls and a wide
  assert.deepEqual(numbered(balls).slice(-3).map((x) => x.no), ["17.5", "17.5", "17.6"]);
});

test("rope: even spacing, outward direction, one mark per ball", () => {
  const at = rope(520, 200);
  const gaps = Array.from({ length: 40 }, (_, i) => {
    const [a, b] = [at(i / 40), at((i + 1) / 40)];
    return Math.hypot(b.x - a.x, b.y - a.y);
  });
  assert.ok(Math.max(...gaps) - Math.min(...gaps) < 1);
  // the middle of the innings is straight ahead, the two ends mirror each other
  assert.ok(Math.abs(at(0.5).y + 200) < 0.01 && at(0.5).ny < -0.99);
  assert.ok(at(0).x < 0 && Math.abs(at(0).x + at(1).x) < 0.01 && Math.abs(at(0).y - at(1).y) < 0.01);
  const marks = ropeMarks(balls);
  assert.deepEqual(marks.filter((m) => m.ball).map((m) => m.ball!.seq), balls.map((b) => b.seq));
  assert.equal(marks.length, balls.length + 12); // two overs left
  assert.equal(marks.find((m) => !m.ball)!.over, 18);
  assert.equal(ropeMarks([]).length, 120);
});
