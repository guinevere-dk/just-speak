import type { ReportedQuestion } from './reported';
import { REPORTED_BATCH_FIVE_LIFE } from './reportedBatchFiveLife';
import { REPORTED_BATCH_FIVE_ACTIVITIES } from './reportedBatchFiveActivities';
import { REPORTED_BATCH_FIVE_SOCIETY } from './reportedBatchFiveSociety';

/** Recalled task facts only. No official question wording or candidate answers are reproduced.
 * Counts, recipients and missing situational details are explicit practice design choices in evidence.
 * No synonym variants are added to increase the question count.
 */
export const REPORTED_BATCH_FIVE: readonly ReportedQuestion[] = [
  ...REPORTED_BATCH_FIVE_LIFE,
  ...REPORTED_BATCH_FIVE_ACTIVITIES,
  ...REPORTED_BATCH_FIVE_SOCIETY,
];
