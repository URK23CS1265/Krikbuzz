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

## The one signature element

The over strip: six slots, one per legal ball. Wides and no-balls sit narrow between them.
The same strip is on the overlay, fan page and scorer. Every ball shows text (4, 6, W, WD, NB), not colour alone.

## Phone and PC

From 1024px wide the screens change layout, not just width. The CSS is at the end of `web/app/globals.css`.

| Screen | Phone | PC |
|---|---|---|
| Match | one column, batters run on top of the board | full-width night ground with the batters running across it, a wall of every ball by over, full batting and bowling cards |
| Scorer | thumb keypad | three parts: board and tools, large keypad, ball-by-ball log. Optional keyboard scoring, off until switched on |
| Voting | two stacked buttons | two equal halves side by side |

## The live signal

Two pixel batters keep running between the wickets on top of the scoreboard while a throw races them.
They stop when the match is paused or over. Offline is only drawn as a sample state (`/match?status=offline`).
When the server exists, its connection must decide whether they run, so movement never claims a live score that isn't.
Each new ball slams its tile into the over strip, and a counter shows seconds since the last ball.

## FOUR, SIX and OUT

An original pixel scene (`web/lib/retro.ts`) plays for 2.8 seconds in the space beside the score, on the overlay and in the floating window.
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
