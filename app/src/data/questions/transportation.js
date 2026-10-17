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
]);
