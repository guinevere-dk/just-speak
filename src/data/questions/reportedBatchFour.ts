import type { ReportedQuestion } from './reported';
import { REPORTED_BATCH_FOUR_LIFE } from './reportedBatchFourLife';
import { REPORTED_BATCH_FOUR_ACTIVITIES } from './reportedBatchFourActivities';
import { REPORTED_BATCH_FOUR_SOCIETY } from './reportedBatchFourSociety';

/** Larger collection across multiple recollections, without multiplying prompt synonyms.
 * Evidence identifies the recalled task. English, Korean and hints are authored practice content.
 * Explicit question/alternative counts are practice design choices unless evidence states them.
 */
export const REPORTED_BATCH_FOUR: readonly ReportedQuestion[] = [
  ...REPORTED_BATCH_FOUR_LIFE,
  ...REPORTED_BATCH_FOUR_ACTIVITIES,
  ...REPORTED_BATCH_FOUR_SOCIETY,
];
