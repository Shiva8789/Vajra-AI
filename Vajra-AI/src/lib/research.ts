export type ResearchSource = {
  title: string;
  url: string;
  domain: string;
  rank: number;
  confidence: number;
};

export type VerificationResult = {
  verified: boolean;
  confidence: number;
  contradictions: string[];
  sources: ResearchSource[];
};

export type ResearchResult = {
  answer: string;
  sources: ResearchSource[];
  verification: VerificationResult;
  confidence: number;
};

export function createEmptyResearchResult(
  answer: string
): ResearchResult {
  return {
    answer,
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