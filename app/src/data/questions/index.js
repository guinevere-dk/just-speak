"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ACTIVE_QUESTION_VARIANTS = exports.ACTIVE_QUESTION_FAMILIES = exports.QUESTION_CATALOG = exports.QUESTION_PACKS = void 0;
const questionCatalog_1 = require("../../domain/questionCatalog");
const travel_1 = require("./travel");
const music_1 = require("./music");
const home_1 = require("./home");
const park_1 = require("./park");
const neighborhood_1 = require("./neighborhood");
const movies_1 = require("./movies");
const cafes_1 = require("./cafes");
const shopping_1 = require("./shopping");
const transportation_1 = require("./transportation");
const exercise_1 = require("./exercise");
const technology_1 = require("./technology");
const weather_1 = require("./weather");
const freeTime_1 = require("./freeTime");
// Pack ordering affects presentation only, never IDs, Family semantics or history.
// Add reviewed content to its pack; never infer answer reuse from a topic label.
exports.QUESTION_PACKS = [travel_1.travelPack, music_1.musicPack, home_1.homePack, park_1.parkPack,
    neighborhood_1.neighborhoodPack, movies_1.moviesPack, cafes_1.cafesPack, shopping_1.shoppingPack, transportation_1.transportationPack, exercise_1.exercisePack,
    technology_1.technologyPack, weather_1.weatherPack, freeTime_1.freeTimePack];
exports.QUESTION_CATALOG = {
    families: exports.QUESTION_PACKS.flatMap(pack => pack.families),
    variants: exports.QUESTION_PACKS.flatMap(pack => pack.variants),
};
(0, questionCatalog_1.assertQuestionCatalog)(exports.QUESTION_CATALOG);
exports.ACTIVE_QUESTION_FAMILIES = exports.QUESTION_CATALOG.families.filter(family => family.selection_status === 'active');
exports.ACTIVE_QUESTION_VARIANTS = exports.QUESTION_CATALOG.variants.filter(variant => variant.selection_status === 'active');
