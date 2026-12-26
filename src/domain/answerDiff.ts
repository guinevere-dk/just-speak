import { analyzeSpeechLanguage } from './opicAssessment';

export type DiffSegmentKind = 'equal' | 'removed' | 'added';

export interface DiffSegment {
  readonly kind: DiffSegmentKind;
  readonly text: string;
}

export type AnswerComparisonResult =
  | {
      readonly mode: 'word_diff';
      readonly segments: readonly DiffSegment[];
      readonly originalText: string;
      readonly improvedText: string;
    }
  | {
      readonly mode: 'stacked';
      readonly reason: 'korean_mixed' | 'short_english' | 'low_similarity' | 'too_long';
      readonly originalText: string;
      readonly improvedText: string;
    };

const MAX_COMBINED_TOKENS = 360;
const EDGE_PUNCTUATION_RE = /^[.,!?;:"'()[\]{}]+|[.,!?;:"'()[\]{}]+$/g;

function normalizeWordKey(token: string): string {
  const lowered = token.toLowerCase();
  const stripped = lowered.replace(EDGE_PUNCTUATION_RE, '');
  return stripped || lowered;
}

function tokenizeWords(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

function pushMerged(out: DiffSegment[], kind: DiffSegmentKind, token: string): void {
  const prev = out[out.length - 1];
  if (prev && prev.kind === kind) {
    out[out.length - 1] = { kind, text: `${prev.text} ${token}` };
  } else {
    out.push({ kind, text: token });
  }
}

/**
 * Compares the learner's original transcript with the AI-refined English script.
 * Automatically falls back to stacked before/after cards for Korean-mixed,
 * ultra-short, overly long, or low-similarity inputs to avoid noisy diffs.
 */
export function buildAnswerComparison(
  originalRaw: string | null | undefined,
  improvedRaw: string | null | undefined,
): AnswerComparisonResult | null {
  const originalText = typeof originalRaw === 'string' ? originalRaw.trim() : '';
  const improvedText = typeof improvedRaw === 'string' ? improvedRaw.trim() : '';
  if (!originalText || !improvedText) return null;

  const stats = analyzeSpeechLanguage(originalText);
  if (stats.koreanCharRatio >= 0.15 || stats.koreanWordCount >= 3) {
    return { mode: 'stacked', reason: 'korean_mixed', originalText, improvedText };
  }
  if (stats.englishWordCount < 5) {
    return { mode: 'stacked', reason: 'short_english', originalText, improvedText };
  }

  const origTokens = tokenizeWords(originalText);
  const impTokens = tokenizeWords(improvedText);
  if (origTokens.length + impTokens.length > MAX_COMBINED_TOKENS) {
    return { mode: 'stacked', reason: 'too_long', originalText, improvedText };
  }

  const m = origTokens.length;
  const n = impTokens.length;
  const origKeys = origTokens.map(normalizeWordKey);
  const impKeys = impTokens.map(normalizeWordKey);

  // Build bottom-up LCS length table.
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (origKeys[i] === impKeys[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const equalCount = dp[0][0];
  const maxLen = Math.max(m, n);
  if (maxLen >= 8 && equalCount / maxLen < 0.15) {
    return { mode: 'stacked', reason: 'low_similarity', originalText, improvedText };
  }

  const segments: DiffSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (origKeys[i] === impKeys[j]) {
      pushMerged(segments, 'equal', impTokens[j]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      pushMerged(segments, 'removed', origTokens[i]);
      i++;
    } else {
      pushMerged(segments, 'added', impTokens[j]);
      j++;
    }
  }
  while (i < m) {
    pushMerged(segments, 'removed', origTokens[i]);
    i++;
  }
  while (j < n) {
    pushMerged(segments, 'added', impTokens[j]);
    j++;
  }

  return { mode: 'word_diff', segments, originalText, improvedText };
}
