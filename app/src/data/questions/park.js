"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parkPack = void 0;
// Existing IDs, prompts, parentage and source provenance are retained from P4-02.
const parkHistory = {
    "families": [
        {
            "id": "fam_park_routine",
            "answer_intent": "Legacy mixed park scope; preserve original notes without automatic cross-prompt reuse.",
            "selection_status": "retired",
            "title_ko": "자주 가는 공원과 그곳에서 하는 활동",
            "topic": "park",
            "task_type": "description",
            "version": 1
        },
        {
            "id": "fam_park_frequent",
            "title_ko": "자주 방문하는 공원과 평소 활동",
            "topic": "park",
            "task_type": "description",
            "version": 1,
            "answer_intent": "Describe the park the learner frequently visits and their usual activities there; it need not be local.",
            "selection_status": "active"
        },
        {
            "id": "fam_park_neighborhood",
            "title_ko": "동네 야외 공원의 풍경",
            "topic": "park",
            "task_type": "description",
            "version": 1,
            "answer_intent": "Describe the scenery of an outdoor park in the learner's neighborhood; frequent visits are not assumed.",
            "selection_status": "active"
        }
    ],
    "variants": [
        {
            "id": "var_park_1",
            "answer_task": "Frequently visited park and usual activities, not necessarily in the neighborhood.",
            "selection_status": "retired",
            "family_id": "fam_park_routine",
            "prompt_en": "Describe a park you frequently visit. What activities do you typically do when you go there?",
            "meaning_ko": "자주 방문하는 공원을 묘사해 주세요. 그곳에 가면 주로 어떤 활동을 하나요?",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "development_only",
            "production_eligible": 0
        },
        {
            "id": "var_park_2",
            "answer_task": "Neighborhood outdoor park and scenery, not necessarily a frequently visited park.",
            "selection_status": "retired",
            "family_id": "fam_park_routine",
            "prompt_en": "Tell me about the outdoor park in your neighborhood. What does the scenery look like?",
            "meaning_ko": "동네에 있는 야외 공원에 대해 말씀해 주세요. 주변 풍경은 어떤 모습인가요?",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "development_only",
            "production_eligible": 0
        },
        {
            "id": "var_park_frequent_1",
            "answer_task": "Frequently visited park and usual activities, not necessarily in the neighborhood.",
            "selection_status": "active",
            "family_id": "fam_park_frequent",
            "prompt_en": "Describe a park you frequently visit. What activities do you typically do when you go there?",
            "meaning_ko": "자주 방문하는 공원을 묘사해 주세요. 그곳에 가면 주로 어떤 활동을 하나요?",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "pilot_reviewed",
            "production_eligible": 1,
            "replaces_variant_id": "var_park_1"
        },
        {
            "id": "var_park_neighborhood_1",
            "answer_task": "Neighborhood outdoor park and scenery, not necessarily a frequently visited park.",
            "selection_status": "active",
            "family_id": "fam_park_neighborhood",
            "prompt_en": "Tell me about the outdoor park in your neighborhood. What does the scenery look like?",
            "meaning_ko": "동네에 있는 야외 공원에 대해 말씀해 주세요. 주변 풍경은 어떤 모습인가요?",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "pilot_reviewed",
            "production_eligible": 1,
            "replaces_variant_id": "var_park_2"
        }
    ]
};
// Alternate wording stays within each corrected P4-02 intent. Retired IDs stay retired.
exports.parkPack = {
    families: parkHistory.families,
    variants: [...parkHistory.variants,
        {
            id: 'var_park_frequent_2', family_id: 'fam_park_frequent',
            prompt_en: 'Tell me about a park you go to often. What is the park like, and how do you usually spend your time there?',
            meaning_ko: '자주 가는 공원에 대해 이야기해 주세요. 어떤 모습의 공원이고, 그곳에서 보통 무엇을 하며 시간을 보내나요?',
            answer_task: 'The same frequently visited park, its features and usual activities; no neighborhood requirement.',
            variant_version: 1, selection_status: 'active', source_type: 'original_app_authored', review_status: 'pilot_reviewed', production_eligible: 1,
        },
        {
            id: 'var_park_neighborhood_2', family_id: 'fam_park_neighborhood',
            prompt_en: 'Describe an outdoor park in your neighborhood. What would someone see in and around that park?',
            meaning_ko: '동네에 있는 야외 공원을 묘사해 주세요. 그 공원 안과 주변에서 어떤 풍경을 볼 수 있나요?',
            answer_task: 'The same neighborhood outdoor park and its scenery; no regular visits or activities assumed.',
            variant_version: 1, selection_status: 'active', source_type: 'original_app_authored', review_status: 'pilot_reviewed', production_eligible: 1,
        },
    ],
};
