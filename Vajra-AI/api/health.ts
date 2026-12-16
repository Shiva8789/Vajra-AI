import type { VercelRequest, VercelResponse } from "@vercel/node";

/** Lightweight deployment check for Vercel serverless function routing. */
export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({
    ok: true,
    service: "vajra-ai-api",
    routes: ["/api/chat", "/api/live-token"],
  });
}
