export type GroundingSource = {
  title: string;
  url: string;
  domain: string;
};

type GroundingChunk = {
  web?: {
    uri?: string;
    title?: string;
  };
};

type GroundingMetadata = {
  groundingChunks?: GroundingChunk[];
};

/**
 * Extract web sources returned by Gemini Google Search grounding.
 *
 * This function only reads Gemini's grounding metadata.
 * It does not perform another search and does not modify
 * the existing Gemini request.
 */
export function extractGroundingSources(
  metadata?: GroundingMetadata
): GroundingSource[] {
  const chunks = metadata?.groundingChunks ?? [];

  const sources: GroundingSource[] = [];

  for (const chunk of chunks) {
    const uri = chunk.web?.uri;

    if (!uri) continue;

    let domain = "";

    try {
      domain = new URL(uri).hostname.replace(/^www\./, "");
    } catch {
      domain = "";
    }

    sources.push({
      title: chunk.web?.title || domain || "Web Source",
      url: uri,
      domain,
    });
  }

  /**
   * Remove duplicate URLs.
   */
  return Array.from(
    new Map(
      sources.map((source) => [source.url, source])
    ).values()
  );
}