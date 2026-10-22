"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.musicPack = void 0;
const pack_1 = require("./pack");
// Existing IDs, prompts, parentage and source provenance are retained from P4-02.
const musicHistory = {
    "families": [
        {
            "id": "fam_music_routine",
            "answer_intent": "Describe habitual music listening and preferred genres or artists.",
            "selection_status": "active",
            "title_ko": "음악 감상 습관과 좋아하는 장르",
            "topic": "music",
            "task_type": "description",
            "version": 1
        }
    ],
    "variants": [
        {
            "id": "var_music_1",
            "answer_task": "Preferred music and usual listening time/place.",
            "selection_status": "active",
            "family_id": "fam_music_routine",
            "prompt_en": "What kind of music do you like listening to? When and where do you usually listen to music?",
            "meaning_ko": "어떤 종류의 음악을 즐겨 듣나요? 주로 언제 어디서 음악을 듣나요?",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "pilot_reviewed",
            "production_eligible": 1
        },
        {
            "id": "var_music_2",
            "answer_task": "Listening routine with preferred artists or genres.",
            "selection_status": "active",
            "family_id": "fam_music_routine",
            "prompt_en": "Tell me about your music listening routine. Do you have any favorite artists or specific genres?",
            "meaning_ko": "음악 감상 일과에 대해 이야기해 주세요. 특별히 좋아하는 아티스트나 장르가 있나요?",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "pilot_reviewed",
            "production_eligible": 1
        }
    ]
};
const musicExpansion = (0, pack_1.defineReviewedPack)('music', [
    {
        "id": "fam_music_outdoor_events_opinion",
        "title_ko": "동네 야외 공연에 대한 의견",
        "task_type": "opinion",
        "answer_intent": "State a view on regular neighborhood outdoor concerts, weigh benefits and resident concerns, and suggest a way to balance them.",
        "variants": [
            {
                "id": "var_music_outdoor_events_opinion_1",
                "prompt_en": "Should a neighborhood hold outdoor concerts regularly? Give your opinion, discuss a benefit and a concern for residents, and suggest a way to balance the two.",
                "meaning_ko": "동네에서 야외 공연을 정기적으로 열어야 할까요? 자신의 의견과 주민에게 생길 이점·우려를 설명하고 둘 사이의 균형을 맞출 방법을 제안해 주세요.",
                "answer_task": "Outdoor-concert opinion: a position, resident benefit and concern, and a balancing proposal."
            },
            {
                "id": "var_music_outdoor_events_opinion_2",
                "prompt_en": "What do you think about having regular outdoor music events in a residential area? Explain a possible advantage and disadvantage for people living there, and recommend how the events could be managed.",
                "meaning_ko": "주거 지역에서 정기적으로 야외 음악 행사를 여는 것을 어떻게 생각하나요? 주민에게 가능한 장점·단점을 설명하고 행사를 운영할 방법을 제안해 주세요.",
                "answer_task": "The same recurring neighborhood music events and a recommendation balancing resident interests."
            }
        ]
    },
    {
        "id": "fam_music_live_performance",
        "title_ko": "현장에서 음악을 들었던 경험",
        "task_type": "experience",
        "answer_intent": "Recount one in-person live music performance, what happened and the personal reaction; no ticketed concert or professional venue required.",
        "variants": [
            {
                "id": "var_music_live_performance_1",
                "prompt_en": "Tell me about a time you listened to a live music performance in person. Where was it, what happened, and how did you feel about the experience?",
                "meaning_ko": "현장에서 음악 공연을 직접 들었던 경험을 이야기해 주세요. 어디였고, 어떤 일이 있었으며, 어떤 기분이 들었나요?",
                "answer_task": "One in-person live music experience: setting, events and feelings."
            },
            {
                "id": "var_music_live_performance_2",
                "prompt_en": "Describe an occasion when you heard music performed live in front of you. Explain the setting, what you remember happening, and your reaction.",
                "meaning_ko": "눈앞에서 연주되거나 불리는 음악을 들었던 때를 설명해 주세요. 당시 상황과 기억나는 일, 자신이 느낀 점을 이야기해 주세요.",
                "answer_task": "The same live performance occasion, remembered events and personal reaction."
            }
        ]
    }
]);
exports.musicPack = {
    families: [...musicHistory.families, ...musicExpansion.families],
    variants: [...musicHistory.variants, ...musicExpansion.variants],
};
