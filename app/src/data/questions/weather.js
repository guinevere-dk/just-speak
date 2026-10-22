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
    {
        "id": "fam_weather_outdoor_plan_problem",
        "title_ko": "날씨 때문에 바뀐 야외 계획",
        "task_type": "problem_solution",
        "answer_intent": "Recount one past outdoor plan disrupted by weather, the response and outcome; no weather emergency or successful rescue required.",
        "variants": [
            {
                "id": "var_weather_outdoor_plan_problem_1",
                "prompt_en": "Tell me about a time the weather disrupted an outdoor plan you had. What had you planned, what changed, how did you respond, and what happened in the end?",
                "meaning_ko": "날씨 때문에 야외 계획에 차질이 생겼던 때를 이야기해 주세요. 원래 계획과 달라진 상황, 자신의 대응, 최종 결과는 무엇이었나요?",
                "answer_task": "Past weather-related plan problem: original plan, disruption, response and outcome."
            },
            {
                "id": "var_weather_outdoor_plan_problem_2",
                "prompt_en": "Describe an occasion when you had to change an outdoor activity because of the weather. Explain the original plan, the problem, what you did, and how it turned out.",
                "meaning_ko": "날씨 때문에 야외 활동을 바꿔야 했던 경험을 설명해 주세요. 원래 계획과 문제, 자신이 한 일과 결과를 이야기해 주세요.",
                "answer_task": "The same weather-disrupted outdoor activity, response and final result."
            }
        ]
    },
]);
