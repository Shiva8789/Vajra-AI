import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createGeminiLiveToken } from "./_lib/gemini.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const result = await createGeminiLiveToken();
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (error) {
    console.error("Vajra AI Live token creation failed:", error);
    const message = error instanceof Error ? error.message : "Could not create a Gemini Live token.";
    return res.status(502).json({ error: message });
  }
}
