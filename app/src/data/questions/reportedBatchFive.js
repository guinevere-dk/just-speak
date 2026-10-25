"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REPORTED_BATCH_FIVE = void 0;
const reportedBatchFiveLife_1 = require("./reportedBatchFiveLife");
const reportedBatchFiveActivities_1 = require("./reportedBatchFiveActivities");
const reportedBatchFiveSociety_1 = require("./reportedBatchFiveSociety");
/** Recalled task facts only. No official question wording or candidate answers are reproduced.
 * Counts, recipients and missing situational details are explicit practice design choices in evidence.
 * No synonym variants are added to increase the question count.
 */
exports.REPORTED_BATCH_FIVE = [
    ...reportedBatchFiveLife_1.REPORTED_BATCH_FIVE_LIFE,
    ...reportedBatchFiveActivities_1.REPORTED_BATCH_FIVE_ACTIVITIES,
    ...reportedBatchFiveSociety_1.REPORTED_BATCH_FIVE_SOCIETY,
];
