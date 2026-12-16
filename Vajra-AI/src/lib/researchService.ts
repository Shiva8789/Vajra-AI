import { runResearch } from "./researchEngine";
import type { ResearchResult } from "./research";

/**
 * Research service.
 *
 * This service is intentionally separate from the existing
 * Gemini chat and image-generation functions.
 */
export async function researchQuestion(
  question: string
): Promise<ResearchResult> {
  const cleanQuestion = question.trim();

  if (!cleanQuestion) {
    return {
      answer: "",
      sources: [],
      verification: {
        verified: false,
        confidence: 0,
        contradictions: [],
        sources: [],
      },
      confidence: 0,
    };
  }

  return runResearch(cleanQuestion);
}