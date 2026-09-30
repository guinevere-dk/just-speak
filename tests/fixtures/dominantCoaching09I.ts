/** Sanitized behavioral fixture: no real user transcript or private content. */
export const MOVIE_DOMINANT_ISSUE = {
  issueType: 'DOMINANT_STORY_BALANCE',
  anchorMode: 'OVERALL_START',
  outranks: 'EXPRESSION_MICRO_POLISH',
} as const;

/** A balanced, on-question answer must not receive a manufactured intro card. */
export const BALANCED_CASE_EXPECTS_OVERALL = false as const;
