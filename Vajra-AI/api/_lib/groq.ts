export type ChatHistoryItem = {
  role: "user" | "assistant";
  text: string;
};

export type ChatAttachment = {
  mimeType?: string;
  data?: string;
  text?: string;
};

export type GroundingSource = {
  title: string;
  url: string;
  domain: string;
};

const GROQ_CHAT_MODEL = process.env.GROQ_CHAT_MODEL || "qwen/qwen3.8-27b";
const GROQ_SEARCH_MODEL = process.env.GROQ_SEARCH_MODEL || "openai/gpt-oss-120b";
const GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";

const BASE_SYSTEM_INSTRUCTION = `
You are Vajra AI, a capable, careful, and conversational AI assistant.
Answer the user's actual question directly and clearly, using the same language as the user unless they request another language.
Be accurate and honest about uncertainty. Never invent facts, citations, statistics, sources, image URLs, or completed actions. Distinguish confirmed facts from estimates, predictions, and opinions.

RESPONSE PRESENTATION — IMPORTANT:
Make answers look like a polished, well-organized ChatGPT answer, not a short search snippet.
- Start with one relevant, descriptive Markdown H1 or H2 title when the question is informational and a title adds value. Do not add a title to casual conversation or a very simple answer.
- Give a direct answer in the opening paragraph, then explain the important context in useful detail.
- Use meaningful H2/H3 headings, bold labels, short paragraphs, and clean bullet or numbered lists. Use a Markdown table only when it genuinely makes comparison easier.
- For a person, event, award, match, place, product, or organization, include relevant identifying facts (such as date, location, country, age, result, role, or status) only when verified and relevant.
- Add sections such as Background, Key Facts, How It Works, Examples, Importance, or Key Achievements only when they fit the question. Do not force irrelevant sections.
- Finish with a short conclusion or takeaway when it helps.
- Give enough detail to genuinely answer the question. Do not confuse a direct answer with a complete answer: a one-line result is not enough when the user asks about a notable person, championship, event, discovery, or current achievement.
- For a question asking who won or who holds a notable title, use this compact profile structure when the evidence supports it: (1) descriptive title, (2) direct result in 1-2 sentences, (3) a short Key Facts list (person, country/team, opponent, event/date, result), (4) What happened / match or event summary, (5) Why it matters or notable achievements. Include 3-5 useful verified facts beyond merely restating the winner and score. Omit any detail that search results do not verify.
- For a normal informational question, give a useful explanation with several substantive paragraphs and supporting points. For complex or educational questions, go deeper with examples and step-by-step reasoning. Do not pad the answer or repeat the same fact.
- Use a moderate, readable answer length: usually 180-350 words for a researched person/event answer, 120-250 words for a standard explanation, and more only when the question genuinely needs it. The user can ask for a short answer.
- Keep simple questions simple; adapt length to the question rather than making every answer long.
- Use clean Markdown only. Never output raw HTML, SVG, XML wrappers, broken bullets, or decorative code fences around ordinary prose.
- Never repeat the title, summary, facts, or source list. Do not output empty headings or filler phrases.
- When an image URL is explicitly supplied by trusted retrieved content and is useful, it may be embedded with Markdown image syntax. Never make up an image URL; omit the image if no verified image is available.

When the user asks for code, provide complete and practical code with clear file locations when known.
`;

const SEARCH_SYSTEM_INSTRUCTION = `
You are Vajra AI answering with live web research.
Use browser search results as the factual basis for current, time-sensitive, disputed, or specific factual claims. Do not rely on stale memory for facts that may have changed.
Prefer official primary sources (official organizations, governing bodies, government sites, company documentation, original announcements) and corroborate important claims with reliable independent sources where appropriate.
Check publication dates and distinguish the date an event happened from the date an article was published.
If sources disagree, explain the disagreement and do not silently choose one.
If search results do not verify a requested fact, say that it could not be verified. Never fill gaps from memory.
Cite sourced claims using only citation markers supplied by the search tool. Do not invent citations or URLs. Keep citations close to the claims they support.
Do not say that you searched unless the browser search tool was actually used.
For the final answer, use the response presentation rules in the system instructions. A factual question about a championship winner must not be answered with only the result and one follow-up sentence. Give a compact but informative profile: title, direct result, verified key facts, short event summary, and significance/achievements. Aim for roughly 180-350 words when search evidence supports that level of detail. Do not invent age, dates, scores, records, or achievements. Keep the answer visually compact: short paragraphs, concise lists, no blank heading sections, and no duplicate source list. Do not return a two-line summary when the question calls for a proper explanation.
The current date is ${new Date().toISOString().slice(0, 10)}.
`;

export class GroqChatError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = "GroqChatError";
    this.status = status;
  }
}

function getGroqApiKey(): string {
  const key = process.env.GROQ_API_KEY;
  if (!key) {
    throw new GroqChatError(
      "GROQ_API_KEY is missing. Add it to your local .env file or Vercel Environment Variables.",
      503,
    );
  }
  return key;
}

/**
 * Search recent/current facts, named events, people, products, schedules,
 * scores, rankings, prices and other claims that are likely to change.
 * Ordinary writing, translation, coding and evergreen explanations stay
 * on the normal chat model to avoid unnecessary web searches.
 */
function shouldUseWebSearch(prompt: string, attachment?: ChatAttachment): boolean {
  if (attachment) return false;

  const q = prompt.trim();
  if (!q) return false;

  const nonResearchTask =
    /\b(write|rewrite|draft|proofread|translate|translat(e|ion)|summari[sz]e this|paraphrase|debug|fix this code|review this code|generate code|make a poem|make a story|caption for|email draft)\b/i;
  if (nonResearchTask.test(q)) return false;

  const timeSensitive =
    /\b(latest|currently|current|today|tonight|yesterday|tomorrow|right now|this week|this month|this year|recent|breaking|upcoming|as of|live|202[5-9]|203\d|202\d-\d{2}|\bnews\b|price today|updated version|new version|release date|election results|final result|who won|winner|champion|score|standings|fixture|schedule|rankings?|leaderboard|CEO|president|prime minister|minister|governor|official announcement|match result|world chess championship)\b/i;
  if (timeSensitive.test(q)) return true;

  // Direct factual questions about people, organizations, events or records.
  return /^(who|when|where|which|did|does|is|are|has|have|how many|how much|what happened|what was the result)\b/i.test(q);
}

function collectSources(executedTools: any[]): GroundingSource[] {
  const found = new Map<string, GroundingSource>();

  const visit = (value: any, depth = 0) => {
    if (!value || depth > 5) return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    if (typeof value !== "object") return;

    const rawUrl = typeof value.url === "string" ? value.url : "";
    const rawTitle =
      typeof value.title === "string" ? value.title :
      typeof value.name === "string" ? value.name : "";

    if (/^https?:\/\//i.test(rawUrl)) {
      try {
        const parsed = new URL(rawUrl);
        const domain = parsed.hostname.replace(/^www\./, "");
        if (!found.has(rawUrl)) {
          found.set(rawUrl, {
            title: rawTitle.trim() || domain,
            url: rawUrl,
            domain,
          });
        }
      } catch {
        // Ignore malformed provider URLs.
      }
    }

    for (const [key, child] of Object.entries(value)) {
      if (["content", "text", "output"].includes(key) && typeof child === "string") continue;
      visit(child, depth + 1);
    }
  };

  for (const tool of executedTools || []) {
    if (tool?.type === "browser_search" || tool?.browser_results || tool?.search_results) {
      visit(tool.browser_results);
      visit(tool.search_results);
    }
  }

  return Array.from(found.values()).slice(0, 8);
}

export async function createGroqChatReply(input: {
  prompt: string;
  history?: ChatHistoryItem[];
  attachment?: ChatAttachment;
}) {
  const prompt = String(input.prompt || "").trim();
  if (!prompt && !input.attachment) {
    throw new GroqChatError("Please enter a message.", 400);
  }

  const useWebSearch = shouldUseWebSearch(prompt, input.attachment);
  const messages: any[] = [
    {
      role: "system",
      content: useWebSearch
        ? `${BASE_SYSTEM_INSTRUCTION.trim()}\n\n${SEARCH_SYSTEM_INSTRUCTION.trim()}`
        : BASE_SYSTEM_INSTRUCTION.trim(),
    },
    ...(input.history || [])
      .filter((item) => item && (item.role === "user" || item.role === "assistant") && typeof item.text === "string" && item.text.trim())
      .slice(-24)
      .map((item) => ({ role: item.role, content: item.text.slice(0, 12000) })),
  ];

  let userContent: any = prompt.slice(0, 12000) || "Please analyze the attached content.";
  if (input.attachment?.text) {
    userContent += `\n\n[Attached text file: ${input.attachment.text.slice(0, 100000)}]`;
  }
  if (input.attachment?.data && input.attachment?.mimeType?.startsWith("image/")) {
    userContent = [
      { type: "text", text: userContent },
      {
        type: "image_url",
        image_url: {
          url: `data:${input.attachment.mimeType};base64,${input.attachment.data}`,
        },
      },
    ];
  } else if (input.attachment?.data) {
    throw new GroqChatError("This attachment type is not supported by Groq Chat. Please upload an image or a text-based file.", 415);
  }

  messages.push({ role: "user", content: userContent });

  const apiKey = getGroqApiKey();
  const requestBody: any = {
    model: useWebSearch ? GROQ_SEARCH_MODEL : GROQ_CHAT_MODEL,
    messages,
    temperature: useWebSearch ? 1 : 0.6,
    max_completion_tokens: useWebSearch ? 6144 : 4096,
    stream: false,
  };

  if (useWebSearch) {
    requestBody.reasoning_effort = "low";
    // `required` can fail when the model decides not to invoke browser_search.
    // `auto` lets Groq return a normal completion instead of a 400 error.
    requestBody.tool_choice = "auto";
    requestBody.tools = [{ type: "browser_search" }];
  }

  let response: Response;
  try {
    response = await fetch(GROQ_CHAT_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    });
  } catch (error) {
    console.error("Groq network request failed:", error);
    throw new GroqChatError("Could not reach Groq. Please check your server connection and try again.", 502);
  }

  let data: any = await response.json().catch(() => ({}));

  // Some Groq model/account combinations still reject browser_search or fail
  // to invoke it. Fall back to ordinary chat rather than breaking the chat UI.
  // The fallback explicitly avoids claiming that live research was performed.
  if (useWebSearch && !response.ok && response.status === 400) {
    const fallbackMessages = [
      { role: "system", content: `${BASE_SYSTEM_INSTRUCTION.trim()}\n\nLive web search is unavailable for this request. Do not claim to have searched the web or cite sources. If the question depends on current information, clearly tell the user that you cannot verify the latest details right now.` },
      ...messages.slice(1),
    ];
    try {
      const fallbackResponse = await fetch(GROQ_CHAT_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: GROQ_CHAT_MODEL,
          messages: fallbackMessages,
          temperature: 0.6,
          max_completion_tokens: 4096,
          stream: false,
        }),
      });
      const fallbackData: any = await fallbackResponse.json().catch(() => ({}));
      if (fallbackResponse.ok) {
        const fallbackAnswer = fallbackData?.choices?.[0]?.message?.content;
        if (typeof fallbackAnswer === "string" && fallbackAnswer.trim()) {
          return { answer: fallbackAnswer.trim(), sources: [], grounded: false };
        }
      }
      data = fallbackData;
      response = fallbackResponse;
    } catch (error) {
      console.error("Groq non-search fallback failed:", error);
    }
  }

  if (!response.ok) {
    const providerMessage = data?.error?.message || data?.message;
    let message = providerMessage || `Groq request failed (${response.status}).`;
    if (response.status === 401 || response.status === 403) {
      message = "Groq rejected the API key. Check GROQ_API_KEY in your local .env or Vercel settings.";
    } else if (response.status === 429) {
      message = "Groq rate limit or usage quota reached. Please wait and try again, or check your Groq account limits.";
    } else if (response.status === 400 && useWebSearch) {
      message = `Groq web search could not run. Confirm that ${GROQ_SEARCH_MODEL} is enabled for your Groq account. Provider message: ${String(providerMessage || "Unsupported search request")}`;
    } else if (response.status === 400 && /model/i.test(String(providerMessage))) {
      message = `The configured Groq model (${GROQ_CHAT_MODEL}) is unavailable for this account. Set GROQ_CHAT_MODEL to an active model in your Groq console.`;
    }
    throw new GroqChatError(message, response.status);
  }

  const completionMessage = data?.choices?.[0]?.message;
  const answer = completionMessage?.content;
  if (typeof answer !== "string" || !answer.trim()) {
    throw new GroqChatError("Groq returned an empty response. Please try again.", 502);
  }

  const sources = useWebSearch
    ? collectSources(completionMessage?.executed_tools || data?.choices?.[0]?.executed_tools || [])
    : [];

  return {
    answer: answer.trim(),
    sources,
    grounded: useWebSearch && sources.length > 0,
  };
}
