import { AnswerGenerationOutput, FeedbackCard } from '../../ai/contracts';

export const MAX_ATOMIC_FEEDBACK_ITEMS = 10;

export type AtomicFeedbackCategory =
  | 'CORE_ISSUE'
  | 'QUESTION_FIT'
  | 'SPOKEN_EXPRESSION'
  | 'STORY_FLOW'
  | 'MEANING_CLARITY'
  | 'NEXT_PRACTICE';

export interface AtomicFeedbackItem {
  key: string;
  category: AtomicFeedbackCategory;
  title: string;
  explanation: string;
  sourceQuote?: string;
  improvedExpression?: string;
  displayOrder: number;
}

const categoryFor = (card: FeedbackCard): AtomicFeedbackCategory => {
  if (card.type === 'corrections') return 'SPOKEN_EXPRESSION';
  if (card.type === 'core_diagnosis') return 'CORE_ISSUE';
  if (card.type === 'intent_recovery') return 'MEANING_CLARITY';
  if (card.type === 'story_flow') return 'STORY_FLOW';
  return 'NEXT_PRACTICE';
};

const importance: Record<AtomicFeedbackCategory, number> = {
  CORE_ISSUE: 100,
  QUESTION_FIT: 95,
  MEANING_CLARITY: 90,
  SPOKEN_EXPRESSION: 75,
  STORY_FLOW: 65,
  NEXT_PRACTICE: 40,
};

/**
 * Product adapter for stored schema 1.1. It never mutates historical output and
 * deliberately splits every correction into its own learner-facing card.
 */
export function normalizeFeedbackToAtomicItems(
  output: AnswerGenerationOutput | null | undefined,
  limit = MAX_ATOMIC_FEEDBACK_ITEMS,
): AtomicFeedbackItem[] {
  if (!output || output.schema_version !== '1.1' || !Array.isArray(output.feedback_cards)) return [];
  const candidates: AtomicFeedbackItem[] = [];
  let order = 0;
  output.feedback_cards.forEach((card, cardIndex) => {
    if (card.type === 'corrections') {
      card.corrections.forEach((correction, correctionIndex) => candidates.push({
        key: `feedback-${cardIndex}-correction-${correctionIndex}`,
        category: categoryFor(card),
        title: card.title_ko,
        explanation: correction.reason_ko,
        sourceQuote: correction.original,
        improvedExpression: correction.improved,
        displayOrder: order++,
      }));
      return;
    }
    candidates.push({
      key: `feedback-${cardIndex}-${card.type}`,
      category: categoryFor(card),
      title: card.title_ko,
      explanation: card.message_ko,
      displayOrder: order++,
    });
  });
  if (candidates.length <= limit) return candidates;
  const selected = [...candidates]
    .sort((a, b) => importance[b.category] - importance[a.category] || a.displayOrder - b.displayOrder)
    .slice(0, Math.max(0, limit));
  return selected.sort((a, b) => a.displayOrder - b.displayOrder);
}

export interface TranscriptMatch {
  start: number;
  end: number;
  matchedBy: 'exact' | 'normalized';
}

function uniqueIndex(haystack: string, needle: string): number | null {
  const first = haystack.indexOf(needle);
  if (first < 0 || haystack.indexOf(needle, first + Math.max(1, needle.length)) >= 0) return null;
  return first;
}

function normalizedWithMap(input: string): { text: string; starts: number[]; ends: number[] } {
  let text = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let pendingSeparator: { start: number; end: number } | null = null;
  let offset = 0;
  for (const original of input) {
    const start = offset;
    offset += original.length;
    const normalized = original.normalize('NFKC').toLocaleLowerCase();
    for (const char of normalized) {
      if (char === "'" || char === '’') continue;
      if (/^[\p{L}\p{N}]$/u.test(char)) {
        if (pendingSeparator && text.length > 0) {
          text += ' '; starts.push(pendingSeparator.start); ends.push(pendingSeparator.end);
        }
        pendingSeparator = null;
        text += char; starts.push(start); ends.push(offset);
      } else {
        pendingSeparator = pendingSeparator
          ? { start: pendingSeparator.start, end: offset }
          : { start, end: offset };
      }
    }
  }
  return { text, starts, ends };
}

/** Maps only a single unambiguous exact/normalized occurrence back to original text. */
export function matchTranscriptSource(transcript: string, sourceQuote?: string): TranscriptMatch | null {
  const quote = sourceQuote?.trim();
  if (!transcript || !quote) return null;
  const exact = uniqueIndex(transcript, quote);
  if (exact !== null) return { start: exact, end: exact + quote.length, matchedBy: 'exact' };
  const source = normalizedWithMap(transcript);
  const target = normalizedWithMap(quote).text;
  if (!target) return null;
  const normalizedIndex = uniqueIndex(source.text, target);
  if (normalizedIndex === null) return null;
  const last = normalizedIndex + target.length - 1;
  if (source.starts[normalizedIndex] === undefined || source.ends[last] === undefined) return null;
  return { start: source.starts[normalizedIndex], end: source.ends[last], matchedBy: 'normalized' };
}
