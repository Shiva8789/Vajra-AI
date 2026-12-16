import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createGroqChatReply, GroqChatError } from "./_lib/groq.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = req.body || {};
    const result = await createGroqChatReply({
      prompt: body.prompt,
      history: body.history,
      attachment: body.attachment,
    });
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json(result);
  } catch (error) {
    console.error("Vajra AI Groq chat API failed:", error);
    const status = error instanceof GroqChatError ? error.status : 500;
    const message = error instanceof Error ? error.message : "Groq chat request failed.";
    return res.status(status).json({ error: message });
  }
}
