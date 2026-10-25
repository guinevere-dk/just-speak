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
const people_1 = require("./people");
const work_1 = require("./work");
const study_1 = require("./study");
const cooking_1 = require("./cooking");
const restaurants_1 = require("./restaurants");
const health_1 = require("./health");
const publicServices_1 = require("./publicServices");
const celebrations_1 = require("./celebrations");
const sports_1 = require("./sports");
const environment_1 = require("./environment");
const clothing_1 = require("./clothing");
const media_1 = require("./media");
const reported_1 = require("./reported");
// Pack ordering affects presentation only, never IDs, Family semantics or history.
// Add reviewed content to its pack; never infer answer reuse from a topic label.
exports.QUESTION_PACKS = [travel_1.travelPack, music_1.musicPack, home_1.homePack, park_1.parkPack,
    neighborhood_1.neighborhoodPack, movies_1.moviesPack, cafes_1.cafesPack, shopping_1.shoppingPack, transportation_1.transportationPack, exercise_1.exercisePack,
    technology_1.technologyPack, weather_1.weatherPack, freeTime_1.freeTimePack,
    people_1.peoplePack, work_1.workPack, study_1.studyPack, cooking_1.cookingPack, restaurants_1.restaurantsPack, health_1.healthPack, publicServices_1.publicServicesPack, celebrations_1.celebrationsPack, sports_1.sportsPack, environment_1.environmentPack, clothing_1.clothingPack, media_1.mediaPack, reported_1.reportedPack];
exports.QUESTION_CATALOG = {
    families: exports.QUESTION_PACKS.flatMap(pack => pack.families),
    variants: exports.QUESTION_PACKS.flatMap(pack => pack.variants),
};
(0, questionCatalog_1.assertQuestionCatalog)(exports.QUESTION_CATALOG);
exports.ACTIVE_QUESTION_FAMILIES = exports.QUESTION_CATALOG.families.filter(family => family.selection_status === 'active');
exports.ACTIVE_QUESTION_VARIANTS = exports.QUESTION_CATALOG.variants.filter(variant => variant.selection_status === 'active');
