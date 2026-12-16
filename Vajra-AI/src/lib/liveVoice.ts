import { GoogleGenAI, Modality } from "@google/genai";

export const LIVE_MODEL = "gemini-3.1-flash-live-preview";

export type LiveVoiceSession = Awaited<ReturnType<GoogleGenAI["live"]["connect"]>>;
export type LiveAudioHandlers = {
  onAudio?: (base64Audio: string) => void;
  onInterrupted?: () => void;
};

const LIVE_SYSTEM_INSTRUCTION = `
You are Vajra AI, a helpful real-time voice assistant.
Speak naturally and clearly. Reply in the language the user speaks.
Keep spoken responses concise but useful. Do not use Markdown or tables.
The user may interrupt you; stop speaking and listen.
`;

async function getEphemeralToken(): Promise<string> {
  const response = await fetch("/api/live-token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.token !== "string" || !data.token) {
    throw new Error(data.error || `Live token request failed (${response.status}).`);
  }
  return data.token;
}

export async function connectLiveVoice(handlers: LiveAudioHandlers = {}): Promise<LiveVoiceSession> {
  const token = await getEphemeralToken();
  const ai = new GoogleGenAI({
    apiKey: token,
    httpOptions: { apiVersion: "v1alpha" },
  });

  return ai.live.connect({
    model: LIVE_MODEL,
    config: {
      responseModalities: [Modality.AUDIO],
      systemInstruction: LIVE_SYSTEM_INSTRUCTION,
      inputAudioTranscription: {},
      outputAudioTranscription: {},
    },
    callbacks: {
      onopen: () => console.log("Vajra AI Live connection opened."),
      onmessage: (message: any) => {
        const parts = message?.serverContent?.modelTurn?.parts;
        if (parts) {
          for (const part of parts) {
            const audioData = part?.inlineData?.data;
            if (audioData) handlers.onAudio?.(audioData);
          }
        }
        if (message?.serverContent?.interrupted) handlers.onInterrupted?.();
      },
      onerror: (event) => console.error("Vajra AI Live connection error:", event),
      onclose: (event) => console.log("Vajra AI Live connection closed:", event),
    },
  });
}

export function sendLiveAudio(session: LiveVoiceSession, base64Audio: string) {
  session.sendRealtimeInput({
    audio: { data: base64Audio, mimeType: "audio/pcm;rate=16000" },
  });
}
