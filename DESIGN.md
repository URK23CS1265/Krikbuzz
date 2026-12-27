# Krikbuzz design

Covers the shared surfaces and Release 1–2 of the master plan (Part 24), plus the fan-facing part of the submission track.
How to run and test it: [README](README.md). `/screens` lists every screen.

Where it came from: [the Pinterest study](docs/pinterest-study.md).

## Look

White and cream, navy for the score, teal for what is selected, a warm red for the one main button, a darker red for wickets.
A four, six or wicket still takes the whole screen. The CSS is in `web/app/fan.css` (app) and `web/app/globals.css` (the rest).

## Phone, tablet and PC

The menu is a bottom bar on phones, a side rail from 640px and a top bar from 1024px. The page never scrolls; long lists
turn pages (`web/app/components/Pages.tsx`). The view is in the address (`?view=live`), so back and shared links work.

## The live signal

The ball keeps turning, and the ball keeps travelling between the stumps, leaving a trail.
The server connection decides whether they run: they stop when the match is paused or the phone is offline, and the header says which.
Each new ball slams its tile into the over strip, and the header says how long ago the score changed.

## Quiet, then loud

Most of the time the ground is dark and the score is the brightest thing on the screen.
Only a 4, a 6 or a wicket is loud: it takes the whole Live screen for two seconds (`Takeover` in `web/app/components/Game.tsx`): the ball races along the ground for a four, climbs towards you for a six, or breaks the stumps.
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
