"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.travelPack = void 0;
// Existing IDs, prompts, parentage and source provenance are retained from P4-02.
exports.travelPack = {
    "families": [
        {
            "id": "fam_travel_desc",
            "answer_intent": "Describe one memorable visited travel destination and its distinctive features.",
            "selection_status": "active",
            "title_ko": "기억에 남는 여행 장소 묘사",
            "topic": "travel",
            "task_type": "description",
            "version": 1
        },
        {
            "id": "fam_travel_exp",
            "answer_intent": "Narrate one problem or difficult challenge during travel, its events and outcome.",
            "selection_status": "retired",
            "title_ko": "여행 중 겪은 뜻밖의 문제와 해결",
            "topic": "travel",
            "task_type": "experience",
            "version": 1
        },
        {
            "id": "fam_travel_unexpected_problem",
            "answer_intent": "Recount one unexpected problem during travel, the response and how it was resolved.",
            "selection_status": "active",
            "title_ko": "여행 중 겪은 뜻밖의 문제와 해결",
            "topic": "travel",
            "task_type": "problem_solution",
            "version": 1
        },
        {
            "id": "fam_travel_difficult_challenge",
            "answer_intent": "Recount one difficult challenge during a trip from its beginning through its outcome; resolution of an unexpected problem is not required.",
            "selection_status": "active",
            "title_ko": "여행 중 겪은 어려운 일",
            "topic": "travel",
            "task_type": "experience",
            "version": 1
        }
    ],
    "variants": [
        {
            "id": "var_travel_desc_1",
            "answer_task": "Memorable visited place: appearance and personal significance.",
            "selection_status": "active",
            "family_id": "fam_travel_desc",
            "prompt_en": "Tell me about a memorable place you visited on a trip. What does it look like and why is it special?",
            "meaning_ko": "여행에서 가본 곳 중 기억에 남는 장소를 묘사해 주세요. 어떤 모습이고 왜 특별한가요?",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "pilot_reviewed",
            "production_eligible": 1
        },
        {
            "id": "var_travel_desc_2",
            "answer_task": "Impressive travel destination: description and memorable features.",
            "selection_status": "active",
            "family_id": "fam_travel_desc",
            "prompt_en": "Describe a travel destination that left a deep impression on you. What stands out in your memory?",
            "meaning_ko": "깊은 인상을 남긴 여행지를 묘사해 주세요. 기억에 가장 남는 것은 무엇인가요?",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "pilot_reviewed",
            "production_eligible": 1
        },
        {
            "id": "var_travel_exp_1",
            "answer_task": "Unexpected travel problem and how it was resolved.",
            "selection_status": "retired",
            "family_id": "fam_travel_exp",
            "prompt_en": "Talk about an unexpected problem you experienced while traveling. How did you resolve the situation?",
            "meaning_ko": "여행 중 겪었던 뜻밖의 문제에 대해 이야기해 주세요. 그 상황을 어떻게 해결했나요?",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "development_only",
            "production_eligible": 0
        },
        {
            "id": "var_travel_exp_2",
            "answer_task": "Difficult travel challenge: events from beginning to outcome.",
            "selection_status": "retired",
            "family_id": "fam_travel_exp",
            "prompt_en": "Have you ever faced a difficult challenge during a trip? Tell me what happened from start to finish.",
            "meaning_ko": "여행 중에 어려운 일을 겪은 적이 있나요? 처음부터 끝까지 어떤 일이 있었는지 말씀해 주세요.",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "development_only",
            "production_eligible": 0
        },
        {
            "id": "var_travel_unexpected_problem_1",
            "answer_task": "Unexpected travel problem and how it was resolved.",
            "selection_status": "active",
            "family_id": "fam_travel_unexpected_problem",
            "prompt_en": "Talk about an unexpected problem you experienced while traveling. How did you resolve the situation?",
            "meaning_ko": "여행 중 겪었던 뜻밖의 문제에 대해 이야기해 주세요. 그 상황을 어떻게 해결했나요?",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "pilot_reviewed",
            "production_eligible": 1,
            "replaces_variant_id": "var_travel_exp_1"
        },
        {
            "id": "var_travel_difficult_challenge_1",
            "answer_task": "Difficult travel challenge: events from beginning to outcome.",
            "selection_status": "active",
            "family_id": "fam_travel_difficult_challenge",
            "prompt_en": "Have you ever faced a difficult challenge during a trip? Tell me what happened from start to finish.",
            "meaning_ko": "여행 중에 어려운 일을 겪은 적이 있나요? 처음부터 끝까지 어떤 일이 있었는지 말씀해 주세요.",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "pilot_reviewed",
            "production_eligible": 1,
            "replaces_variant_id": "var_travel_exp_2"
        }
    ]
};
