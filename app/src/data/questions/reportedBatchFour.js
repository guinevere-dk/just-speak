"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REPORTED_BATCH_FOUR = void 0;
const reportedBatchFourLife_1 = require("./reportedBatchFourLife");
const reportedBatchFourActivities_1 = require("./reportedBatchFourActivities");
const reportedBatchFourSociety_1 = require("./reportedBatchFourSociety");
/** Larger collection across multiple recollections, without multiplying prompt synonyms.
 * Evidence identifies the recalled task. English, Korean and hints are authored practice content.
 * Explicit question/alternative counts are practice design choices unless evidence states them.
 */
exports.REPORTED_BATCH_FOUR = [
    ...reportedBatchFourLife_1.REPORTED_BATCH_FOUR_LIFE,
    ...reportedBatchFourActivities_1.REPORTED_BATCH_FOUR_ACTIVITIES,
    ...reportedBatchFourSociety_1.REPORTED_BATCH_FOUR_SOCIETY,
];
