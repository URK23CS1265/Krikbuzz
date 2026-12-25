# Krikbuzz design

Covers the shared surfaces and Release 1–2 of the master plan (Part 24), plus the fan-facing part of the submission track.
How to run and test it: [README](README.md). `/screens` lists every screen.

Where it came from: [the Pinterest study](docs/pinterest-study.md).

## Phone and PC

The layout changes at 1024px. Phones and tablets on their side use the PC arrangement, smaller. The CSS is in `web/app/match.css` (match) and `web/app/globals.css` (the rest).

| Screen | Phone | PC |
|---|---|---|
| Match | score in the sky, stumps and ball below it, strip and menu under the thumb | the same scene full width, strip with runs in each over, menu on the left |
| Scorer | thumb keypad, other tools behind More | board and tools, large keypad, ball-by-ball log, optional keyboard scoring |
| Voting | the ground in each team's colour, stacked | the same, side by side |

## One screen at a time

The match page is an app, not a scrolling page. A menu (bottom bar on phones, left rail on a PC) switches between
Live, Scorecard, Predict, Chat and Ask. The score, chase and running batters stay on every screen.

- The view is in the address (`?view=scorecard`), so the back button and shared links work.
- Lists measure how many rows fit and turn pages (`web/app/components/Pages.tsx`).
- The middle of the Live screen says one thing at a time: what you missed, how the last over went, or the latest ball.
- Language, team, animations and sign-in are in Settings. Floating the score is a button beside it.
- Words are plain: "Need 6 runs from 7 balls", "Needs 5.1 an over". Short codes stay on the scorer and the overlay.

## The live signal

The ball keeps turning, and two pixel batters keep running between the wickets on the big screen.
The server connection decides whether they run: they stop when the match is paused or the phone is offline, and the header says which.
Each new ball slams its tile into the over strip, and the header says how long ago the score changed.

## Quiet, then loud

Most of the time the ground is dark and the score is the brightest thing on the screen.
Only a 4, a 6 or a wicket is loud: it takes the whole Live screen for two seconds (`Takeover` in `web/app/components/Game.tsx`).
Runs are green with a huge 4 or 6. A wicket is red with a huge OUT over the broken stumps. The batter's name and the new score are always on it.

- It is gone before the next ball, and clicks pass through it, so the menu keeps working.
- On Scorecard, Predict, Chat and Ask it plays only on the small screen at the top, so nobody is interrupted while typing or choosing.
- People who turn animations off, or ask their device for less motion, get a still picture.

## Floating score

`web/lib/float.ts` draws the score to a canvas and plays it as a muted video in the browser's picture-in-picture window.
It stays above other apps while the browser is open or minimised. Closing the tab or browser closes it.

## Rules the screens follow

- Score outranks voting everywhere. Fan support steps aside while a FOUR, SIX or OUT plays.
- Voting shows two equal team buttons and no percentages until the vote is in.
- "Fan support" is accepted votes, never a winning chance. No fake starter votes.
- Every chase score comes from one delivery list (`web/lib/cricket.ts`). Votes are fixed samples.
- Visible keyboard focus, reduced motion, no sound.

## Not designed yet

Creator accounts, QR code and short link, logo upload, vertical and watchalong templates,
result graphics, recap, chat mute and report, payments.
The engine is a prototype: no runs off a no-ball or extra wides, no real offline queue or correction history.
