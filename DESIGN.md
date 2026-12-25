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
| night | `#080d18` | behind everything |
| ink | `#0d1526` | text on light surfaces, dark surfaces on the overlay |
| text / quiet | `#f4f7fd` / `#a9b5cf` | main and secondary text |
| page | `#eef1f6` | the scorer's daylight page |
| good | `#15803d` | FOUR, winning, ahead of the rate, online |
| marigold | `#f2b705` | SIX, just behind the rate |
| wicket | `#c81e1e` | OUT, losing, well behind the rate, offline |

Good and bad are always from the batting side. Dots, runs, wides and no-balls stay neutral. Voting never uses these colours.

Type: Anek Tamil (Latin and Tamil), weight 600 for scores and headings, 400 for the rest. Size and space do the work, not boldness.

Surfaces: glass panels lit from above, with a bright top edge and a deep soft shadow. Only fours, sixes, wickets and the next ball glow.

## The idea: the innings is the stadium

The match page is a floodlit ground at night (`web/app/components/Stadium.tsx`, `web/lib/rope.ts`).

- Each over is a section of the stands, left to right. Each ball is a bar of light in it: longer means more runs, a wicket is full length.
- The red ball marks where the next delivery goes. The over being bowled is outlined.
- The two team colours are the light coming from each side.
- The pixel game plays on the stadium's LED screen, which swings forward for FOUR, SIX and OUT.
- Pointing at a bar names the ball. "Over by over" below tells the same innings in plain words, newest first, so nothing depends on colour, a mouse or knowing cricket terms.
- Runs left and balls left are two bars on one scale. If the runs bar is longer, the chase is behind.

The scorer stays bright because it is used outdoors in sunlight.

Where it came from: [the Pinterest study](docs/pinterest-study.md).

## Phone and PC

The layout changes at 1024px. The CSS is in `web/app/globals.css`.

| Screen | Phone | PC |
|---|---|---|
| Match | stadium, chase, team cards, this over; menu under the thumb | stadium with a team card on each side and the score strip below; menu on the left |
| Scorer | thumb keypad, other tools behind More | board and tools, large keypad, ball-by-ball log, optional keyboard scoring |
| Voting | two lit panels, stacked | two lit panels, side by side |

## One screen at a time

The match page is an app, not a scrolling page. A menu (bottom bar on phones, left rail on a PC) switches between Live, Overs,
Players, Missed, Pop out and Vote (Play on the submission page). The score, chase and running batters stay on every screen.

- The view is in the address (`?view=overs`), so the back button and shared links work.
- The list of overs works out how many fit and turns pages.
- Screens under 540px tall (a phone on its side, very large text) may scroll, so nothing is ever cut off.
- Words are plain: "Far behind", "2 out for 32 runs", "Facing now". Short codes stay on the scorer and the overlay.

## The live signal

Two pixel batters keep running between the wickets on the LED screen while a throw races them.
They stop when the match is paused or over. Offline is only drawn as a sample state (`/match?status=offline`).
When the server exists, its connection must decide whether they run, so movement never claims a live score that isn't.
Each new ball slams its tile into the over strip, and a counter shows seconds since the last ball.

## FOUR, SIX and OUT

An original pixel scene (`web/lib/retro.ts`) plays for 2.8 seconds on the LED screen, and the boundary lights up in the same colour. It also plays on the overlay and in the floating window.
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
