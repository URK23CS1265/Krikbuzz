// The floating score: a canvas played as a muted video, so the browser can keep it above other apps
// (picture-in-picture, the same feature video sites use). It lives outside React so moving between pages keeps it open.
import { useSyncExternalStore } from "react";
import { ballLabel, isLegal, oversText, runRate, type Moment } from "./cricket.ts";
import { every, getLive, MOMENT_MS, onNewBall, read } from "./live.ts";
import { drawGround, drawRetro, lessMotion, STILL_MS } from "./retro.ts";
import { color } from "./theme.ts";

const W = 640;
const H = 360;
const ART = { w: 160, h: 50 }; // drawn small, shown four times larger
const FRAME_MS = 83;

type AppleVideo = HTMLVideoElement & {
  webkitSupportsPresentationMode?: (mode: string) => boolean;
  webkitSetPresentationMode?: (mode: string) => void;
  webkitPresentationMode?: string;
};

type FloatState = "loading" | "unsupported" | "ready" | "open";
let state: FloatState = "loading";
let video: AppleVideo | undefined;
const listeners = new Set<() => void>();
const setState = (next: FloatState) => {
  state = next;
  listeners.forEach((fn) => fn());
};

const TONE = { good: color.good, warn: color.marigold, bad: color.wicket };
const TILE = { four: color.good, six: color.marigold, out: color.wicket };

function painter(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d")!;
  const small = Object.assign(document.createElement("canvas"), { width: ART.w, height: ART.h });
  const art = small.getContext("2d")!;
  const family = getComputedStyle(document.body).fontFamily;
  let moment: { kind: Moment; start: number } | undefined;
  let clock = 0;
  onNewBall((kind) => (moment = kind && { kind, start: performance.now() }));

  return () => {
    const m = getLive();
    const { summary: s, standing, batting, innings } = read(m.balls);
    const chasing = !s.done && !!s.need && s.ballsLeft > 0;
    const status = chasing ? { ...standing, text: `Needs ${runRate(s.need!, s.ballsLeft).toFixed(1)} an over` } : standing;
    const over = s.done && innings === 2;
    const stopped = m.link !== "live" ? "Reconnecting" : m.running ? undefined : "Match paused";
    if (moment && performance.now() - moment.start > MOMENT_MS) moment = undefined;

    if (moment) {
      drawRetro(art, ART.w, ART.h, moment.kind, lessMotion() ? STILL_MS : performance.now() - moment.start);
    } else {
      const running = !stopped && !over && !lessMotion();
      if (running) clock += FRAME_MS;
      drawGround(art, ART.w, ART.h, clock, running ? "run" : "rest");
    }
    c.imageSmoothingEnabled = false;
    c.drawImage(small, 0, 0, W, 200);

    // The score strip is always visible, whatever plays above it.
    c.fillStyle = color.ink;
    c.fillRect(0, 200, W, H - 200);
    c.fillStyle = moment ? TILE[moment.kind] : TONE[status.tone];
    c.fillRect(0, 200, W, 8);
    const text = (value: string, x: number, y: number, size: number, fill: string, max: number) => {
      c.font = `700 ${size}px ${family}`;
      c.fillStyle = fill;
      c.fillText(value, x, y, max);
    };
    text(`${s.runs}/${s.wickets}`, 20, 300, 96, "#ffffff", 270);
    text(stopped ?? (over ? status.text : s.need === undefined ? batting.name : `Need ${s.need} from ${s.ballsLeft}`), 310, 256, 42, "#ffffff", 315);
    // Solid red, green or gold label: easier to read on the dark board than coloured text.
    const label = over ? (status.tone === "good" ? "Won" : status.tone === "bad" ? "Lost" : "Tied") : status.text;
    c.font = `700 25px ${family}`;
    c.fillStyle = TONE[status.tone];
    c.fillRect(310, 268, Math.min(c.measureText(label).width, 290) + 20, 36);
    text(label, 320, 294, 25, status.tone === "warn" ? color.ink : "#ffffff", 290);
    text(`${oversText(s.legal)} overs`, 20, 344, 28, "#ffffff", 150);
    s.thisOver.slice(-8).forEach((b, i, all) => {
      const size = 40;
      const x = W - 15 - (all.length - i) * (size + 5);
      const [label] = ballLabel(b);
      const big = b.wicket ? "out" : !b.extra && b.runs === 4 ? "four" : !b.extra && b.runs === 6 ? "six" : undefined;
      c.fillStyle = big ? TILE[big] : b.runs && isLegal(b) ? color.goodSoft : color.page;
      c.fillRect(x, 312, size, 38);
      c.textAlign = "center";
      text(label, x + size / 2, 339, label.length > 1 ? 19 : 25, big === "four" || big === "out" ? "#ffffff" : color.ink, size - 4);
      c.textAlign = "left";
    });
  };
}

/** Gets the video playing before anyone taps, because browsers only float a video that is already running. */
export async function prepareFloat() {
  if (video) return;
  const v: AppleVideo = document.createElement("video");
  const apple = !!v.webkitSupportsPresentationMode?.("picture-in-picture");
  const standard = "requestPictureInPicture" in v && document.pictureInPictureEnabled;
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  if (!("captureStream" in canvas) || (!apple && !standard)) return setState("unsupported");

  video = v;
  v.muted = true;
  v.playsInline = true;
  v.setAttribute("aria-hidden", "true");
  v.style.cssText = "position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0;pointer-events:none";
  document.body.append(v);

  const paint = painter(canvas);
  paint();
  v.srcObject = canvas.captureStream();
  // Until the window is open, one frame a second is enough and saves battery.
  let tick = 0;
  every(FRAME_MS, () => (state === "open" || tick++ % 12 === 0) && paint());
  const sync = () => setState(document.pictureInPictureElement === v || v.webkitPresentationMode === "picture-in-picture" ? "open" : "ready");
  v.addEventListener("enterpictureinpicture", sync);
  v.addEventListener("leavepictureinpicture", sync);
  v.addEventListener("webkitpresentationmodechanged", sync);
  // A paused window would show an old score as if it were current.
  v.addEventListener("pause", () => state === "open" && v.play().catch(() => {}));
  try {
    await v.play();
  } catch {
    // The tap on the button starts it instead.
  }
  sync();
}

/** Call straight from a tap: browsers refuse to float anything otherwise. */
export async function toggleFloat() {
  if (!video) return;
  if (video.webkitSetPresentationMode && !("requestPictureInPicture" in video)) {
    (video as AppleVideo).webkitSetPresentationMode!(state === "open" ? "inline" : "picture-in-picture");
  } else if (document.pictureInPictureElement) {
    await document.exitPictureInPicture();
  } else {
    if (video.paused) void video.play();
    await video.requestPictureInPicture();
  }
}

const watch = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const useFloat = () => useSyncExternalStore(watch, () => state, () => "loading" as const);
