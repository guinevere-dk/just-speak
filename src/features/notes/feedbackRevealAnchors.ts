import { AtomicFeedbackItem, TranscriptMatch, matchTranscriptSource } from './atomicFeedback';

export type FeedbackAnchorMode =
  | 'OVERALL_START'
  | 'SOURCE_ANCHORED'
  | 'WRAP_UP_END'
  | 'SAFE_FLOATING_FALLBACK';

export interface RevealFeedbackItem {
  item: AtomicFeedbackItem;
  anchorMode: FeedbackAnchorMode;
  match: TranscriptMatch | null;
}

export function resolveFeedbackAnchor(
  item: AtomicFeedbackItem,
  match: TranscriptMatch | null,
): FeedbackAnchorMode {
  if (match) return 'SOURCE_ANCHORED';
  if (item.sourceQuote) return 'SAFE_FLOATING_FALLBACK';
  if (item.category === 'CORE_ISSUE' || item.category === 'QUESTION_FIT' || item.category === 'MEANING_CLARITY') {
    return 'OVERALL_START';
  }
  if (item.category === 'NEXT_PRACTICE') return 'WRAP_UP_END';
  return 'SAFE_FLOATING_FALLBACK';
}

/**
 * Presentation-only ordering. Stored model output remains untouched: one useful
 * opening point, source-linked coaching in transcript order, safe fallbacks,
 * then one next-practice wrap-up.
 */
export function orderFeedbackForReveal(
  items: AtomicFeedbackItem[],
  transcript: string,
): RevealFeedbackItem[] {
  let overallUsed = false;
  let wrapUpUsed = false;
  const resolved = items.map(item => {
    const match = matchTranscriptSource(transcript, item.sourceQuote);
    let anchorMode = resolveFeedbackAnchor(item, match);
    if (anchorMode === 'OVERALL_START') {
      if (overallUsed) anchorMode = 'SAFE_FLOATING_FALLBACK';
      else overallUsed = true;
    }
    if (anchorMode === 'WRAP_UP_END') {
      if (wrapUpUsed) anchorMode = 'SAFE_FLOATING_FALLBACK';
      else wrapUpUsed = true;
    }
    return { item, match, anchorMode };
  });

  const overall = resolved.filter(entry => entry.anchorMode === 'OVERALL_START');
  const sourceAnchored = resolved
    .filter(entry => entry.anchorMode === 'SOURCE_ANCHORED')
    .sort((a, b) => (a.match?.start ?? 0) - (b.match?.start ?? 0)
      || a.item.displayOrder - b.item.displayOrder);
  const fallback = resolved
    .filter(entry => entry.anchorMode === 'SAFE_FLOATING_FALLBACK')
    .sort((a, b) => a.item.displayOrder - b.item.displayOrder);
  const wrapUp = resolved.filter(entry => entry.anchorMode === 'WRAP_UP_END');
  return [...overall, ...sourceAnchored, ...fallback, ...wrapUp];
}

export function feedbackCategoryLabel(item: AtomicFeedbackItem): string {
  switch (item.category) {
    case 'CORE_ISSUE':
    case 'QUESTION_FIT':
      return '핵심 코칭';
    case 'MEANING_CLARITY':
      return '의미를 분명하게';
    case 'STORY_FLOW':
      return '스토리 흐름';
    case 'NEXT_PRACTICE':
      return '다음 연습';
    default:
      return item.category === 'SPOKEN_EXPRESSION' &&
        item.sourceQuote &&
        /[가-힣]/.test(item.sourceQuote) &&
        item.improvedExpression &&
        /[A-Za-z]/.test(item.improvedExpression)
        ? '영어 문장 구성'
        : '더 자연스럽게';
  }
}
