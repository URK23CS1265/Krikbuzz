import { upgradeWebSocket } from "@vercel/functions";
import { hosted } from "../../server/hosted.ts";

export const maxDuration = 300;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  if (params.get("matchId") !== "demo") return new Response("Unknown match", { status: 404 });
  const cursor = params.get("since");
  if (cursor !== null && (!/^\d+$/.test(cursor) || Number(cursor) > 2147483647)) return new Response("Invalid sequence", { status: 400 });
  return upgradeWebSocket(async socket => {
    socket.on("error", () => socket.terminate());
    const { demo } = await hosted();
    await demo.sync();
    if (socket.readyState === 1) await demo.join(socket, cursor === null ? demo.runStart : Number(cursor));
  }, { maxPayload: 1024 });
}
