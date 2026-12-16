export type VectorDocument = {
  id: string;
  text: string;
  metadata?: Record<string, string>;
};

export type VectorSearchResult = {
  document: VectorDocument;
  score: number;
};

/**
 * Temporary in-memory vector store.
 *
 * This is only the foundation for the RAG layer.
 * It does not replace the database and does not persist
 * data after the page is refreshed.
 */
const documents: VectorDocument[] = [];

/**
 * Add a document to the local RAG collection.
 */
export function addDocument(document: VectorDocument): void {
  const existingIndex = documents.findIndex(
    (item) => item.id === document.id
  );

  if (existingIndex >= 0) {
    documents[existingIndex] = document;
    return;
  }

  documents.push(document);
}

/**
 * Add multiple documents.
 */
export function addDocuments(
  newDocuments: VectorDocument[]
): void {
  newDocuments.forEach(addDocument);
}

/**
 * Get all stored documents.
 */
export function getDocuments(): VectorDocument[] {
  return [...documents];
}

/**
 * Basic text-based retrieval foundation.
 *
 * Real embeddings + vector similarity will be connected
 * in the next database integration step.
 */
export function searchDocuments(
  query: string,
  limit = 5
): VectorSearchResult[] {
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  return documents
    .map((document) => {
      const text = document.text.toLowerCase();

      const matches = terms.filter((term) =>
        text.includes(term)
      ).length;

      const score =
        terms.length > 0
          ? matches / terms.length
          : 0;

      return {
        document,
        score,
      };
    })
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Clear the temporary collection.
 */
export function clearDocuments(): void {
  documents.length = 0;
}