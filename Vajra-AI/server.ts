import "dotenv/config";
import express from "express";
import { createServer } from "vite";
import { createGeminiLiveToken } from "./api/_lib/gemini";
import { createGroqChatReply, GroqChatError } from "./api/_lib/groq";

const api = express();
api.use(express.json({ limit: "8mb" }));

api.post("/api/chat", async (req, res) => {
  try {
    const result = await createGroqChatReply({
      prompt: req.body?.prompt,
      history: req.body?.history,
      attachment: req.body?.attachment,
    });
    res.setHeader("Cache-Control", "no-store");
    res.json(result);
  } catch (error) {
    console.error("Local chat API error:", error);
    const status = error instanceof GroqChatError ? error.status : 500;
    res.status(status).json({ error: error instanceof Error ? error.message : "Groq chat failed." });
  }
});

api.post("/api/live-token", async (_req, res) => {
  try {
    const result = await createGeminiLiveToken();
    res.setHeader("Cache-Control", "no-store");
    res.json(result);
  } catch (error) {
    console.error("Local Live token API error:", error);
    res.status(502).json({ error: error instanceof Error ? error.message : "Gemini Live token failed." });
  }
});

const apiPort = Number(process.env.API_PORT || 8787);
const webPort = Number(process.env.PORT || 5173);

api.listen(apiPort, "127.0.0.1", async () => {
  const vite = await createServer({
    configFile: "./vite.config.ts",
    server: {
      host: "0.0.0.0",
      port: webPort,
      strictPort: true,
      proxy: { "/api": `http://127.0.0.1:${apiPort}` },
    },
  });
  await vite.listen();
  vite.printUrls();
  console.log(`Vajra AI API ready on http://127.0.0.1:${apiPort}`);
});
