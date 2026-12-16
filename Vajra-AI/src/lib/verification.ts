import type {
  ResearchSource,
  VerificationResult,
} from "./research";

/**
 * Rank sources by basic reliability signals.
 *
 * This is intentionally conservative.
 * It does NOT claim that a source is true merely because
 * it has a high ranking.
 */
export function rankSources(
  sources: ResearchSource[]
): ResearchSource[] {
  const ranked = sources.map((source) => {
    const domain = source.domain.toLowerCase();

    let score = 0.5;

    // Primary / official sources
    if (
      domain.endsWith(".gov") ||
      domain.endsWith(".gov.in") ||
      domain.endsWith(".edu") ||
      domain.endsWith(".ac.in")
    ) {
      score += 0.3;
    }

    // Well-known research / academic domains
    if (
      domain.includes("who.int") ||
      domain.includes("nih.gov") ||
      domain.includes("nature.com") ||
      domain.includes("sciencedirect.com") ||
      domain.includes("ieee.org")
    ) {
      score += 0.2;
    }

    score = Math.min(score, 1);

    return {
      ...source,
      confidence: Number(score.toFixed(2)),
    };
  });

  return ranked
    .sort((a, b) => b.confidence - a.confidence)
    .map((source, index) => ({
      ...source,
      rank: index + 1,
    }));
}

/**
 * Creates a conservative verification result.
 *
 * Actual claim verification will be connected to
 * Gemini/Search evidence in the next integration step.
 */
export function createVerificationResult(
  sources: ResearchSource[],
  contradictions: string[] = []
): VerificationResult {
  const rankedSources = rankSources(sources);

  const confidence =
    rankedSources.length > 0
      ? rankedSources.reduce(
          (sum, source) => sum + source.confidence,
          0
        ) / rankedSources.length
      : 0;

  return {
    verified:
      rankedSources.length > 0 &&
      contradictions.length === 0,
    confidence: Number(confidence.toFixed(2)),
    contradictions,
    sources: rankedSources,
  };
}