# Krikbuzz design

Covers the shared surfaces and Release 1–2 of the master plan (Part 24), plus the fan-facing part of the submission track.
How to run and test it: [README](README.md). `/screens` lists every screen.

Where it came from: [the Pinterest study](docs/pinterest-study.md).

## Match centre

The default view is a broadcast scoreboard. A navy stadium backdrop frames the score, the batting side and the chase equation. The over strip and player figures sit immediately below. White panels on cool grey separate live data from fan actions. Teal marks the active view. Anek Tamil uses tabular figures for the score and regular text for commentary. Spacing follows a 4px rhythm.

At desktop widths the left column carries the score and match views. The right column holds the next prediction and live standings. On phones the same controls follow the feed and the bottom Predict shortcut opens the next over. Fans can scroll through commentary separately from chat. The scorecard, chat and Ask retain their own paged lists.

The address tracks each view, including `?view=chat` and `?view=ask`. Team, language and motion preferences live in Settings. A fan can follow the match without creating an account.

## Motion

The current over marks a new ball as it arrives. Live plays fours, sixes and wickets inside the stadium panel. Full-screen celebrations are reserved for Today and intentional replays from Highlights. A wicket never covers a prediction or chat draft on Live.

## Floating score

`web/lib/float.ts` draws the score to a canvas and plays it as a muted video in the browser's picture-in-picture window.
It stays above other apps while the browser is open or minimised. Closing the tab or browser closes it.

## Rules the screens follow

- Score outranks voting everywhere. Fan support steps aside while a FOUR, SIX or OUT plays.
- Voting shows two equal team buttons and no percentages until the vote is in.
- "Fan support" is accepted votes, never a winning chance. No fake starter votes.
- Every chase score comes from one delivery list (`web/lib/cricket.ts`). Fan votes come from the match API.
- Visible keyboard focus, reduced motion, no sound.

## Not designed yet

Creator accounts, QR code and short link, logo upload, vertical and watchalong templates,
result graphics, recap, chat mute and report, payments.
The engine is a prototype: no runs off a no-ball or extra wides, no real offline queue or correction history.
