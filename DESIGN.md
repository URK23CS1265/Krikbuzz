# Krikbuzz design (first pass, 25 Dec 2026)

Covers the shared surfaces and Release 1–2 of the master plan (Part 24), plus the fan-facing part of the submission track.
Everything starts from sample data. Balls you score are shared between tabs of one browser (`web/lib/live.ts`). There is no backend, so other devices and OBS do not update yet.

```powershell
npm --prefix web install
npm --prefix web run dev
```

`/` lists every screen and state. `npm --prefix web test` checks the cricket numbers.

## How OpenUI is used

[OpenUI](https://github.com/thesysdev/openui) is a generative-UI framework: an LLM writes its language and a renderer draws it.
The commercial product has no AI (Part 4), so only the component library `@openuidev/react-ui` is used
(Button, Input, Modal, RadioGroup, Tabs), themed in `web/app/providers.tsx`. No model, no API key.
The overlay uses plain CSS because OBS needs a transparent page with fixed geometry.

## Tokens (`web/lib/theme.ts`)

| Name | Value | Use |
|---|---|---|
| ink | `#14213d` | scoreboard surface, text |
| page / card | `#eef1f6` / `#ffffff` | backgrounds |
| quiet / line | `#4a5773` / `#d5dbe6` | secondary text, borders |
| good | `#15803d` | FOUR, winning, ahead of the rate, connected |
| goodSoft | `#d3f0dc` | ones, twos and threes |
| marigold | `#f2b705` | SIX, and "just behind the rate" |
| wicket | `#c81e1e` | OUT, losing, well behind the rate, offline |

Good and bad are always from the batting side. Dots, wides and no-balls stay neutral. Voting never uses these colours.

Type: Anek Tamil (Latin and Tamil). Narrow width for big scores, normal width elsewhere.
Team colours appear only on team elements.

## The idea: the rope is the innings

The match page is the ground. The two team colours meet behind an oval, and the boundary rope carries the innings:
one mark per ball, clockwise from the top, 20 overs to a lap (`web/lib/rope.ts`, `web/app/components/Oval.tsx`).
The red ball sits where the next delivery will land and moves round as the match goes on.

- Longer mark, more runs. A wicket is a full-length red mark, a wide or no-ball is thin.
- Pointing at a mark names the ball. "Every ball" below is the same innings as a table, so nothing depends on colour or a mouse.
- Runs left and balls left are two bars on one scale. If the runs bar is longer, the chase is behind.
- The batters run on the pitch in the middle while the score is live.
- Team names are set as poster lettering. Cards wear the colour of the team they describe.

Where it came from: [the Pinterest study](docs/pinterest-study.md).

## Phone and PC

The layout changes at 1024px. The CSS is in `web/app/globals.css`.

| Screen | Phone | PC |
|---|---|---|
| Match | round ground, batting team above, bowling team below | wide oval, a team on each side, score strip along the bottom |
| Scorer | thumb keypad | board and tools, large keypad, ball-by-ball log, optional keyboard scoring |
| Voting | two full-width halves, stacked | two full-height halves, side by side |

## The live signal

Two pixel batters keep running between the wickets on the pitch while a throw races them.
They stop when the match is paused or over. Offline is only drawn as a sample state (`/match?status=offline`).
When the server exists, its connection must decide whether they run, so movement never claims a live score that isn't.
Each new ball slams its tile into the over strip, and a counter shows seconds since the last ball.

## FOUR, SIX and OUT

An original pixel scene (`web/lib/retro.ts`) plays for 2.8 seconds across the ground, and the rope lights up in the same colour. It also plays on the overlay and in the floating window.
The score stays visible throughout. People who ask their device for less motion get a still picture.

## Floating score

`web/lib/float.ts` draws the score to a canvas and plays it as a muted video in the browser's picture-in-picture window.
It stays above other apps while the browser is open or minimised. Closing the tab or browser closes it.

## Rules the screens follow

- Score outranks voting everywhere. Fan support steps aside while a FOUR, SIX or OUT plays.
- Voting shows two equal team buttons and no percentages until the vote is in.
- "Fan support" is accepted votes, never a winning chance. No fake starter votes.
- Every chase score comes from one delivery list (`web/lib/cricket.ts`). Votes, leaderboard points, score age and the first-innings total are fixed samples.
- Visible keyboard focus, reduced motion, no sound.

## Not designed yet

Signup/login, creator accounts, QR code and short link, logo upload, vertical and watchalong templates,
result graphics, recap, AI commentary line, chat mute/report, dark mode, payments.
The engine is a prototype: no runs off a no-ball or extra wides, no real offline queue or correction history.
