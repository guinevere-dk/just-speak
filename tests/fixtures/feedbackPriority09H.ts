export type PriorityIssueType =
  | 'TEST_LIKE_OPENING'
  | 'WRONG_SPOKEN_COLLOCATION'
  | 'MEANING_CLARITY'
  | 'BROKEN_LOCATIVE_STRUCTURE'
  | 'OPTIONAL_INTENSIFIER_POLISH';

/** Sanitized, test-only attention-budget fixture; never used as production selection logic. */
export const PARK_PRIORITY_FIXTURE = {
  capacity: 4,
  candidates: [
    { issueType: 'TEST_LIKE_OPENING' as const, priorityTier: 3 },
    { issueType: 'WRONG_SPOKEN_COLLOCATION' as const, priorityTier: 3 },
    { issueType: 'MEANING_CLARITY' as const, priorityTier: 2 },
    { issueType: 'BROKEN_LOCATIVE_STRUCTURE' as const, priorityTier: 2 },
    { issueType: 'OPTIONAL_INTENSIFIER_POLISH' as const, priorityTier: 5 },
  ],
};

export const PARK_SELECTED_PRIORITY_ISSUE_TYPES: PriorityIssueType[] = [
  ...PARK_PRIORITY_FIXTURE.candidates,
]
  .sort((a, b) => a.priorityTier - b.priorityTier)
  .slice(0, PARK_PRIORITY_FIXTURE.capacity)
  .map(candidate => candidate.issueType);
