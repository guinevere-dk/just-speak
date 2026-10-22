"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.transportationPack = void 0;
const pack_1 = require("./pack");
exports.transportationPack = (0, pack_1.defineReviewedPack)('transportation', [
    {
        id: 'fam_transportation_regular_journey', title_ko: '자주 가는 곳까지 이동하는 방법', task_type: 'routine',
        answer_intent: 'Explain the usual journey to one regularly visited destination, including travel method and route; no work commute or vehicle ownership assumed.',
        variants: [
            { id: 'var_transportation_regular_journey_1', prompt_en: 'Choose a place you go to regularly. How do you usually get there? Describe your route and the way you travel.',
                meaning_ko: '정기적으로 가는 곳 한 곳을 골라 주세요. 보통 어떻게 가나요? 이동 경로와 방법을 설명해 주세요.', answer_task: 'One regular journey: destination, route and travel method.' },
            { id: 'var_transportation_regular_journey_2', prompt_en: 'Think of a trip you make often in your daily life. Take me through the usual journey from where you start to your destination.',
                meaning_ko: '일상에서 자주 이동하는 구간을 떠올려 보세요. 출발지에서 목적지까지 평소에 어떻게 가는지 차례대로 설명해 주세요.', answer_task: 'The same everyday journey from starting point to destination.' },
        ],
    },
    {
        id: 'fam_transportation_unexpected_delay', title_ko: '이동 중 지연과 대응', task_type: 'problem_solution',
        answer_intent: 'Recount one unexpected delay during a journey, how the learner responded and the result; any travel method is allowed.',
        variants: [
            { id: 'var_transportation_unexpected_delay_1', prompt_en: 'Tell me about a time you were unexpectedly delayed while getting somewhere. What caused the delay, and what did you do?',
                meaning_ko: '어딘가로 가던 중 예상치 못하게 지체된 경험을 이야기해 주세요. 원인은 무엇이었고, 어떻게 대응했나요?', answer_task: 'One journey delay, its cause and the response.' },
            { id: 'var_transportation_unexpected_delay_2', prompt_en: 'Describe a journey that took longer than you expected because of a delay. Explain what happened, how you handled it, and the outcome.',
                meaning_ko: '지연 때문에 예상보다 오래 걸린 이동 경험을 설명해 주세요. 어떤 일이 있었고, 어떻게 대응했으며, 결과는 어땠나요?', answer_task: 'The same delayed journey, response and outcome.' },
        ],
    },
    {
        "id": "fam_transportation_delay_message",
        "title_ko": "약속에 늦는 상황과 대안 전하기",
        "task_type": "roleplay",
        "answer_intent": "Leave a friend a message about an unexpected travel delay and offer two ways to adjust the meeting; no specific transport mode is assumed.",
        "variants": [
            {
                "id": "var_transportation_delay_message_1",
                "prompt_en": "You are on your way to meet a friend, but an unexpected travel delay means you will be late. Leave your friend a message explaining the situation and suggesting two ways to adjust your meeting.",
                "meaning_ko": "친구를 만나러 가는 중 예상치 못한 이동 지연으로 늦게 됐습니다. 친구에게 상황을 설명하고 만남을 조정할 방법 두 가지를 제안하는 메시지를 남겨 주세요.",
                "answer_task": "Delay-message roleplay: explain being late and propose two meeting adjustments."
            },
            {
                "id": "var_transportation_delay_message_2",
                "prompt_en": "Imagine you cannot reach a meeting with your friend on time because your journey has been delayed. Speak a message to the friend, explain what happened, and offer two alternative arrangements.",
                "meaning_ko": "이동이 지연되어 친구와의 약속에 제시간에 도착할 수 없는 상황입니다. 친구에게 무슨 일이 생겼는지 설명하고 대안 두 가지를 제안하는 메시지를 말해 주세요.",
                "answer_task": "The same delayed journey and two adjustments, as a direct message to the friend."
            }
        ]
    },
    {
        "id": "fam_transportation_two_methods",
        "title_ko": "같은 목적지로 가는 두 방법 비교",
        "task_type": "comparison",
        "answer_intent": "Compare two possible ways to reach the same destination using time and convenience; no vehicle ownership or personal preference required.",
        "variants": [
            {
                "id": "var_transportation_two_methods_1",
                "prompt_en": "Choose one destination and compare two ways you could get there. How do the travel time and convenience differ?",
                "meaning_ko": "목적지 한 곳을 고르고 그곳에 갈 수 있는 두 가지 방법을 비교해 주세요. 이동 시간과 편리함은 어떻게 다른가요?",
                "answer_task": "Two travel methods for one destination compared by time and convenience."
            },
            {
                "id": "var_transportation_two_methods_2",
                "prompt_en": "Think of a place you can reach in two different ways. Compare those options in terms of how long they take and how convenient they are.",
                "meaning_ko": "서로 다른 두 방법으로 갈 수 있는 장소 한 곳을 떠올려 보세요. 두 방법을 걸리는 시간과 편리함을 기준으로 비교해 주세요.",
                "answer_task": "The same destination and two travel options, using shared time and convenience criteria."
            }
        ]
    },
]);
