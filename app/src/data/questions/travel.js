"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.travelPack = void 0;
const pack_1 = require("./pack");
// Existing IDs, prompts, parentage and source provenance are retained from P4-02.
const travelHistory = {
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
const travelExpansion = (0, pack_1.defineReviewedPack)('travel', [
    {
        "id": "fam_travel_hotel_inquiry",
        "title_ko": "숙소에 필요한 정보 묻기",
        "task_type": "roleplay",
        "answer_intent": "Speak to hotel staff as a prospective guest and ask three questions about a planned stay; no staff replies or completed booking required.",
        "variants": [
            {
                "id": "var_travel_hotel_inquiry_1",
                "prompt_en": "You are considering a stay at a hotel. Speak to the hotel staff and ask three questions to get information you need before booking.",
                "meaning_ko": "호텔에 머무는 것을 생각하고 있습니다. 호텔 직원에게 직접 말하듯 예약 전에 필요한 정보를 묻는 질문 세 가지를 해 주세요.",
                "answer_task": "Hotel inquiry: address staff directly and ask three questions before booking."
            },
            {
                "id": "var_travel_hotel_inquiry_2",
                "prompt_en": "Imagine contacting a hotel about a possible stay. Ask the staff three questions that would help you decide whether to book a room.",
                "meaning_ko": "숙박을 고려하며 호텔에 문의하는 상황입니다. 객실을 예약할지 결정하는 데 도움이 될 질문 세 가지를 직원에게 해 주세요.",
                "answer_task": "The same prospective hotel stay and three information-seeking questions."
            }
        ]
    },
    {
        "id": "fam_travel_booking_change",
        "title_ko": "숙박 예약 일정 변경 요청하기",
        "task_type": "roleplay",
        "answer_intent": "Tell hotel staff that a travel schedule changed, request a booking change and propose two possible arrangements; this is direct roleplay, not a past-trip narrative.",
        "variants": [
            {
                "id": "var_travel_booking_change_1",
                "prompt_en": "Your travel schedule has changed after you booked a hotel. Speak to the hotel staff, explain the situation, and suggest two possible ways to change your booking.",
                "meaning_ko": "호텔을 예약한 뒤 여행 일정이 바뀌었습니다. 직원에게 직접 상황을 설명하고 예약을 변경할 수 있는 방법 두 가지를 제안해 주세요.",
                "answer_task": "Booking-change roleplay: explain the changed schedule and propose two arrangements to staff."
            },
            {
                "id": "var_travel_booking_change_2",
                "prompt_en": "Imagine you can no longer stay at a hotel on the dates you reserved because your travel plans changed. Contact the staff, explain why you need a change, and offer two alternatives.",
                "meaning_ko": "여행 계획이 바뀌어 예약한 날짜에 호텔에 묵을 수 없는 상황입니다. 직원에게 변경이 필요한 이유를 설명하고 대안 두 가지를 제시해 주세요.",
                "answer_task": "The same changed travel schedule and two alternative hotel booking arrangements."
            }
        ]
    },
    {
        "id": "fam_travel_responsible_visitors",
        "title_ko": "관광객의 지역 배려에 대한 의견",
        "task_type": "opinion",
        "answer_intent": "Discuss one way tourism can affect local residents and recommend at least one practical action visitors can take to reduce negative effects.",
        "variants": [
            {
                "id": "var_travel_responsible_visitors_1",
                "prompt_en": "What can visitors do to reduce the negative effects of tourism on local residents? Discuss one effect and explain at least one realistic action that tourists could take.",
                "meaning_ko": "관광객은 지역 주민에게 미치는 부정적인 영향을 줄이기 위해 무엇을 할 수 있을까요? 영향 한 가지와 관광객이 실천할 수 있는 행동을 하나 이상 설명해 주세요.",
                "answer_task": "Tourism opinion: one effect on local residents and at least one practical visitor action."
            },
            {
                "id": "var_travel_responsible_visitors_2",
                "prompt_en": "How can tourists be more considerate of people living in the places they visit? Describe one possible problem for residents and recommend at least one practical way visitors could help.",
                "meaning_ko": "관광객이 방문 지역의 주민을 더 배려하려면 어떻게 해야 할까요? 주민에게 생길 수 있는 문제 한 가지와 관광객이 도울 수 있는 현실적인 방법을 하나 이상 제안해 주세요.",
                "answer_task": "The same resident-focused tourism issue and at least one realistic action by visitors."
            }
        ]
    },
    {
        "id": "fam_travel_first_trip_memory",
        "title_ko": "처음 기억나는 여행 경험",
        "task_type": "experience",
        "answer_intent": "Recount an early trip remembered by the learner, including the setting, events and reaction; no overseas travel or problem is required.",
        "variants": [
            {
                "id": "var_travel_first_trip_memory_1",
                "prompt_en": "Tell me about one of the earliest trips you can remember. Where did you go, what happened during the trip, and how did you feel about it?",
                "meaning_ko": "기억나는 이른 시기의 여행 하나를 이야기해 주세요. 어디에 갔고, 여행 중 어떤 일이 있었으며, 어떤 기분이 들었나요?",
                "answer_task": "One early remembered trip: destination, events and personal reaction."
            },
            {
                "id": "var_travel_first_trip_memory_2",
                "prompt_en": "Think back to an early travel experience you still remember. Describe where you went, what you did there, and your reaction to the experience.",
                "meaning_ko": "지금도 기억나는 이른 시기의 여행 경험을 떠올려 보세요. 어디에 가서 무엇을 했고, 그 경험에 어떤 느낌을 받았는지 설명해 주세요.",
                "answer_task": "The same early remembered trip, its activities and the learner's feelings."
            }
        ]
    },
    {
        "id": "fam_travel_planning_preference",
        "title_ko": "여행 계획 방식의 선호와 이유",
        "task_type": "preference_reason",
        "answer_intent": "Choose detailed travel planning or a flexible plan and support the preference with personal reasons; no particular past trip required.",
        "variants": [
            {
                "id": "var_travel_planning_preference_1",
                "prompt_en": "When planning a trip, do you prefer a detailed schedule or a flexible plan? Explain which approach suits you and why.",
                "meaning_ko": "여행을 준비할 때 자세한 일정과 유연한 계획 중 어느 쪽을 더 좋아하나요? 자신에게 맞는 방식과 그 이유를 설명해 주세요.",
                "answer_task": "Travel-planning preference: detailed versus flexible, with personal reasons."
            },
            {
                "id": "var_travel_planning_preference_2",
                "prompt_en": "Would you rather organize each part of a trip in advance or leave room to decide along the way? Tell me which you prefer and what makes it right for you.",
                "meaning_ko": "여행의 각 부분을 미리 정하는 것과 현장에서 결정할 여유를 두는 것 중 무엇을 더 좋아하나요? 선호하는 방식과 자신에게 맞는 이유를 말씀해 주세요.",
                "answer_task": "The same detailed-or-flexible travel-planning preference and reasons."
            }
        ]
    },
    {
        "id": "fam_travel_future_trip_plan",
        "title_ko": "가 보고 싶은 여행의 계획",
        "task_type": "description",
        "answer_intent": "Describe a desired future trip, intended activities and reasons for those plans; no past travel required.",
        "variants": [
            {
                "id": "var_travel_future_trip_plan_1",
                "prompt_en": "Describe a trip you would like to take in the future. Where would you go, what would you plan to do, and why?",
                "meaning_ko": "앞으로 가 보고 싶은 여행을 설명해 주세요. 어디에 가서 무엇을 할 계획이며, 이유는 무엇인가요?",
                "answer_task": "Describe a desired future trip, intended activities and reasons for those plans; no past travel required."
            },
            {
                "id": "var_travel_future_trip_plan_2",
                "prompt_en": "Tell me about a future journey you hope to make. Describe the destination, the activities you have in mind and your reasons for planning them.",
                "meaning_ko": "앞으로 해 보고 싶은 여행을 말해 주세요. 목적지와 생각해 둔 활동, 그렇게 계획한 이유를 설명해 주세요.",
                "answer_task": "Describe a desired future trip, intended activities and reasons for those plans; no past travel required."
            }
        ]
    }
]);
exports.travelPack = {
    families: [...travelHistory.families, ...travelExpansion.families],
    variants: [...travelHistory.variants, ...travelExpansion.variants],
};
