export type GroqChatResult = {
  answer: string;
  sources: { title: string; url: string; domain: string }[];
  grounded?: boolean;
};

async function fileToPayload(file: File) {
  if (file.size > 3 * 1024 * 1024) {
    throw new Error("Please attach a file smaller than 3 MB.");
  }

  if (file.type.startsWith("image/")) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return { mimeType: file.type, data: btoa(binary) };
  }

  if (file.type.startsWith("text/") || /json|javascript|xml|csv/.test(file.type) || /\.(txt|md|csv|json|xml|js|ts|tsx|jsx|html|css)$/i.test(file.name)) {
    const text = await file.text();
    if (text.length > 100000) throw new Error("Please attach a text file smaller than 100 KB of text.");
    return { mimeType: file.type || "text/plain", text };
  }

  throw new Error("Groq Chat supports image and text-based attachments. This file type cannot be read by the current chat model.");
}

export async function getGroqChatResponse(
  prompt: string,
  conversationHistory: { role: "user" | "assistant"; text: string }[] = [],
  attachment?: File,
): Promise<GroqChatResult> {
  const payload: any = { prompt, history: conversationHistory };
  if (attachment) payload.attachment = await fileToPayload(attachment);

  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Groq chat request failed (${response.status}).`);
  }
  return {
    answer: typeof data.answer === "string" ? data.answer : "No response generated.",
    sources: Array.isArray(data.sources) ? data.sources : [],
    grounded: data.grounded === true,
  };
}

export async function getAIResponse(
  prompt: string,
  conversationHistory: { role: "user" | "assistant"; text: string }[] = [],
  attachment?: File,
): Promise<string> {
  const result = await getGroqChatResponse(prompt, conversationHistory, attachment);
  if (!result.sources.length) return result.answer;

  // Present verified sources as a tidy, readable list of blue clickable titles.
  // Keep links already present in the model answer from appearing twice.
  const answer = result.answer;
  const sourceItems = result.sources
    .filter((source) => typeof source.url === "string" && /^https?:\/\//i.test(source.url))
    .filter((source) => !answer.includes(source.url))
    .map((source) => {
      const title = (source.title || source.domain || "Source")
        .replace(/[\[\]<>]/g, "")
        .trim();
      return `- [${title}](${source.url})`;
    });

  if (!sourceItems.length) return answer;
  const sourceHeadingAlreadyPresent = /^#{1,3}\s*(sources|references|official sources)\s*$/im.test(answer);
  return `${answer}\n\n${sourceHeadingAlreadyPresent ? "" : "### Sources\n"}${sourceItems.join("\n")}`;
}
