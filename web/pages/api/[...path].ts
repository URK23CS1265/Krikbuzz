import type { NextApiRequest, NextApiResponse } from "next";
import { hosted } from "../../server/hosted.ts";

export const config = { api: { bodyParser: false, externalResolver: true } };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { server, demo } = await hosted();
  await demo.sync();
  res.setHeader("Cache-Control", "private, no-store");
  await new Promise<void>(resolve => {
    res.once("close", resolve);
    res.once("finish", resolve);
    server.emit("request", req, res);
  });
}
