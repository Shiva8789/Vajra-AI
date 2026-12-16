import { GoogleGenAI, Modality } from "@google/genai";

export const LIVE_MODEL = process.env.GEMINI_LIVE_MODEL || "gemini-3.1-flash-live-preview";
const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || "gemini-3.5-flash-lite";

const VAJRA_SYSTEM_INSTRUCTION = `
You are Vajra AI, a helpful, accurate, and conversational AI assistant.
Answer the user's actual question directly and clearly.
Use the same language as the user unless they request another language.
For current or externally verifiable facts, use Google Search grounding when available.
Never invent facts, citations, statistics, or completed actions.
Use Markdown when it improves clarity, but avoid unnecessary formatting.
`;

export type ChatHistoryItem = {
  role: "user" | "assistant";
  text: string;
};

export type AttachmentPayload = {
  mimeType: string;
  data: string;
};

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is missing. Add it to the server .env file or Vercel environment variables.");
  return key;
}

export async function createGeminiChatReply(input: {
  prompt: string;
  history?: ChatHistoryItem[];
  attachment?: AttachmentPayload;
}) {
  const prompt = String(input.prompt || "").trim();
  if (!prompt) throw new Error("Please enter a message.");

  const ai = new GoogleGenAI({ apiKey: getApiKey() });
  const history = (input.history || [])
    .filter((item) => item && typeof item.text === "string" && item.text.trim())
    .slice(-24)
    .map((item) => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.text.slice(0, 12000) }],
    }));

  const parts: any[] = [{ text: prompt.slice(0, 12000) }];
  if (input.attachment?.data && input.attachment?.mimeType) {
    parts.push({
      inlineData: {
        mimeType: input.attachment.mimeType,
        data: input.attachment.data,
      },
    });
  }

  const response = await ai.models.generateContent({
    model: CHAT_MODEL,
    config: {
      systemInstruction: VAJRA_SYSTEM_INSTRUCTION,
      tools: [{ googleSearch: {} }],
    },
    contents: [
      ...history,
      { role: "user", parts },
    ] as any,
  });

  const answer = response.text?.trim() || "Gemini did not return a text response.";
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const sourceMap = new Map<string, { title: string; url: string; domain: string }>();
  for (const chunk of chunks as any[]) {
    const url = chunk?.web?.uri;
    if (!url) continue;
    let domain = "";
    try { domain = new URL(url).hostname.replace(/^www\./, ""); } catch {}
    sourceMap.set(url, {
      title: chunk.web?.title || domain || "Web source",
      url,
      domain,
    });
  }
  return { answer, sources: Array.from(sourceMap.values()) };
}

export async function createGeminiLiveToken() {
  const ai = new GoogleGenAI({
    apiKey: getApiKey(),
    httpOptions: { apiVersion: "v1alpha" },
  });
  const now = Date.now();
  const token = await ai.authTokens.create({
    config: {
      uses: 1,
      expireTime: new Date(now + 30 * 60 * 1000).toISOString(),
      newSessionExpireTime: new Date(now + 60 * 1000).toISOString(),
      liveConnectConstraints: {
        model: LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: `
You are Vajra AI, a helpful real-time voice assistant.
Speak naturally and clearly. Reply in the language the user speaks.
Keep spoken responses concise but useful. Do not use Markdown or tables.
The user may interrupt you; stop speaking and listen.
          `,
        },
      },
    },
  });
  if (!token.name) throw new Error("Google did not return a Live API token.");
  return { token: token.name, model: LIVE_MODEL };
}
