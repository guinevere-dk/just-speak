"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.weatherPack = void 0;
const pack_1 = require("./pack");
exports.weatherPack = (0, pack_1.defineReviewedPack)('weather', [
    {
        id: 'fam_weather_preferred_season', title_ko: '좋아하는 계절과 그 이유', task_type: 'preference_reason',
        answer_intent: 'Choose one preferred season and explain the appeal of its weather and activities; no specific past event required.',
        variants: [
            { id: 'var_weather_preferred_season_1', prompt_en: 'Which season do you enjoy most? Tell me about its weather and the things you like doing that make it your favorite.',
                meaning_ko: '어느 계절을 가장 좋아하나요? 그 계절의 날씨와 즐겨 하는 활동을 바탕으로 좋아하는 이유를 말씀해 주세요.', answer_task: 'Preferred season, its weather and enjoyable activities.' },
            { id: 'var_weather_preferred_season_2', prompt_en: 'Describe your favorite season and explain why you look forward to it. How do the weather and your activities make it enjoyable?',
                meaning_ko: '가장 좋아하는 계절과 그 계절을 기다리는 이유를 설명해 주세요. 날씨와 활동이 어떤 즐거움을 주나요?', answer_task: 'The same preferred season supported by weather and activity reasons.' },
        ],
    },
]);
