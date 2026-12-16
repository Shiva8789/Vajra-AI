import {
  createEmptyResearchResult,
  type ResearchResult,
} from "./research";

import {
  createVerificationResult,
} from "./verification";

import {
  searchDocuments,
} from "./vectorStore";

/**
 * Research Engine
 *
 * This layer prepares the structure for:
 * 1. RAG retrieval
 * 2. Source verification
 * 3. Source ranking
 * 4. Confidence scoring
 *
 * Existing Gemini chat functionality is intentionally
 * not modified here.
 */
export async function runResearch(
  question: string
): Promise<ResearchResult> {
  const cleanQuestion = question.trim();

  if (!cleanQuestion) {
    return createEmptyResearchResult("");
  }

  /**
   * RAG retrieval
   */
  const ragResults = searchDocuments(cleanQuestion, 5);

  const ragSources = ragResults.map((result, index) => ({
    title:
      result.document.metadata?.title ||
      `Knowledge Document ${index + 1}`,

    url:
      result.document.metadata?.url ||
      "",

    domain:
      result.document.metadata?.domain ||
      "local-knowledge",

    rank: index + 1,

    confidence: result.score,
  }));

  /**
   * Verification layer
   *
   * Web-grounding sources will be connected here
   * in the next integration step.
   */
  const verification = createVerificationResult(
    ragSources
  );

  return {
    answer: "",
    sources: verification.sources,
    verification,
    confidence: verification.confidence,
  };
}