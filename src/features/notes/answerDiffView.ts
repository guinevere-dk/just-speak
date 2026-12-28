export interface SentenceComparisonPair {
  original: string;
  improved: string;
}

function splitSentences(raw: string): string[] {
  return raw
    .trim()
    .split(/(?<=[.!?])\s+/)
    .map(part => part.trim())
    .filter(Boolean);
}

/** Pairs original and improved sentences for clean stacked comparison cards. */
export function splitComparisonIntoSentencePairs(
  originalText: string,
  improvedText: string,
): SentenceComparisonPair[] {
  const originals = splitSentences(originalText);
  const improved = splitSentences(improvedText);
  const count = Math.max(originals.length, improved.length);
  const pairs: SentenceComparisonPair[] = [];
  for (let i = 0; i < count; i++) {
    const original = originals[i] ?? '';
    const refined = improved[i] ?? '';
    if (original || refined) {
      pairs.push({ original, improved: refined });
    }
  }
  return pairs;
}
