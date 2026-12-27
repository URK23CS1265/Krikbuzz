import WebSocket from "ws";
import assert from "node:assert/strict";

// Run with node server/check-live.mjs https://your-host
const base = new URL(process.argv[2]);
const url = new URL("/ws?matchId=demo", base);
url.protocol = base.protocol === "https:" ? "wss:" : "ws:";
// Server time minus the local send time bounds the clock offset from above.
// This includes the outbound leg, so reported latency is conservative.
let offset = Infinity;
for (let i = 0; i < 5; i++) {
  const start = Date.now();
  const response = await fetch(new URL("/api/health", base));
  const timestamp = response.headers.get("x-server-time");
  assert.ok(response.ok && timestamp && Number.isFinite(+timestamp));
  offset = Math.min(offset, Number(timestamp) - start);
  await response.text();
}
const total = 50;
const count = 8;
const clients = [];
let ready = 0, first = 0, worst = 0, latest = 0, ai = 0;
const received = new Map();
const timeout = setTimeout(() => {
  console.error({ ready, received: Object.fromEntries(received) });
  process.exit(1);
}, 65000);

for (let i = 0; i < total; i++) {
  const socket = new WebSocket(url);
  clients.push(socket);
  let last, live = false;
  socket.on("message", data => {
    const m = JSON.parse(data);
    if (m.type === "live") {
      live = true;
      if (++ready === total) first = latest + 1;
    }
    if (m.type === "commentary" && i === 0) ai++;
    if (m.type !== "ball") return;
    if (last !== undefined) assert.equal(m.seq, last + 1);
    last = m.seq;
    latest = Math.max(last, latest);
    if (!first || !live || last < first) return;
    worst = Math.max(worst, Date.now() + offset - Date.parse(m.at));
    received.set(last, (received.get(last) ?? 0) + 1);
    if (received.get(first + count - 1) === total) {
      for (let n = first; n < first + count; n++) assert.equal(received.get(n), total);
      console.log({ clients: ready, deliveries: count * total, first, last, upperBoundMs: worst, ai });
      clients.forEach(s => s.close());
      const resume = new WebSocket(url + "&since=" + (last - 3));
      let cursor = last - 3;
      resume.on("message", data => {
        const msg = JSON.parse(data);
        if (msg.type === "ball") assert.equal(msg.seq, ++cursor);
        if (msg.type === "live") {
          assert.ok(cursor >= last);
          console.log("Replay verified through",cursor);
          clearTimeout(timeout);
          resume.close();
          assert.ok(worst < 1000, "A delivery exceeded one second");
        }
      });
    }
  });
}
