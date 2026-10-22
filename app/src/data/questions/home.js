"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.homePack = void 0;
const pack_1 = require("./pack");
// Existing IDs, prompts, parentage and source provenance are retained from P4-02.
const homeHistory = {
    "families": [
        {
            "id": "fam_home_change",
            "answer_intent": "Compare the childhood home with the current home using their key differences.",
            "selection_status": "active",
            "title_ko": "현재 집과 어릴 적 살던 집의 비교",
            "topic": "home",
            "task_type": "comparison",
            "version": 1
        }
    ],
    "variants": [
        {
            "id": "var_home_comp_1",
            "answer_task": "Compare childhood and current homes through key differences.",
            "selection_status": "active",
            "family_id": "fam_home_change",
            "prompt_en": "Compare the home you lived in as a child to the home you live in now. What are the key differences?",
            "meaning_ko": "어릴 적 살던 집과 현재 살고 있는 집을 비교해 주세요. 가장 큰 차이점은 무엇인가요?",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "pilot_reviewed",
            "production_eligible": 1
        },
        {
            "id": "var_home_comp_2",
            "answer_task": "Describe differences between childhood and current homes.",
            "selection_status": "active",
            "family_id": "fam_home_change",
            "prompt_en": "What noticeable changes exist between your childhood house and your current living space?",
            "meaning_ko": "어릴 적 살던 가옥과 현재의 주거 공간 사이에 어떤 눈에 띄는 변화가 있나요?",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "pilot_reviewed",
            "production_eligible": 1
        }
    ]
};
const homeAdditions = (0, pack_1.defineReviewedPack)('home', [
    {
        id: 'fam_home_current_description', title_ko: '지금 사는 집의 모습', task_type: 'description',
        answer_intent: 'Describe the current home through its layout, rooms and atmosphere; no childhood comparison or past problem.',
        variants: [
            { id: 'var_home_current_description_1', prompt_en: 'Describe the home you live in now. How is it laid out, and what are its main rooms or spaces like?',
                meaning_ko: '지금 사는 집을 묘사해 주세요. 공간은 어떻게 배치되어 있고, 주요 방이나 공간은 어떤 모습인가요?', answer_task: 'Current home: layout and main spaces.' },
            { id: 'var_home_current_description_2', prompt_en: 'Help me picture your current home. Tell me about the different spaces and the overall feel of the place.',
                meaning_ko: '현재 집의 모습을 떠올릴 수 있게 설명해 주세요. 여러 공간과 집의 전반적인 느낌을 이야기해 주세요.', answer_task: 'The same current home described through its spaces and atmosphere.' },
        ],
    },
    {
        id: 'fam_home_relaxing_routine', title_ko: '집에서 쉬는 평소 방식', task_type: 'routine',
        answer_intent: 'Explain the usual activities and sequence used to relax at home; no particular room or past occasion required.',
        variants: [
            { id: 'var_home_relaxing_routine_1', prompt_en: 'What do you usually do when you have time to relax at home? Describe your usual activities and how you spend that time.',
                meaning_ko: '집에서 쉴 시간이 생기면 보통 무엇을 하나요? 평소 하는 활동과 시간을 보내는 방식을 설명해 주세요.', answer_task: 'Usual relaxation activities at home and how that time is spent.' },
            { id: 'var_home_relaxing_routine_2', prompt_en: 'Tell me about your routine for unwinding at home. Walk me through the things you normally do to relax.',
                meaning_ko: '집에서 긴장을 풀고 쉬는 평소 방식을 이야기해 주세요. 보통 무엇을 하며 쉬는지 차례대로 설명해 주세요.', answer_task: 'The same home relaxation routine and its usual sequence.' },
        ],
    },
    {
        "id": "fam_home_shared_time_memory",
        "title_ko": "집에서 다른 사람과 보낸 기억",
        "task_type": "experience",
        "answer_intent": "Recount one memorable occasion spent with other people at a home, including activities and personal significance; hosting or home ownership is not assumed.",
        "variants": [
            {
                "id": "var_home_shared_time_memory_1",
                "prompt_en": "Tell me about a memorable time you spent with other people at someone's home. What did you do together, and why do you remember that occasion?",
                "meaning_ko": "누군가의 집에서 다른 사람들과 보낸 시간 중 기억에 남는 한 번을 이야기해 주세요. 함께 무엇을 했고, 왜 그때가 기억에 남나요?",
                "answer_task": "One shared occasion at a home: activities together and reason it is memorable."
            },
            {
                "id": "var_home_shared_time_memory_2",
                "prompt_en": "Think of an occasion at a home when you spent time with others and made a lasting memory. Describe what happened and what made it meaningful to you.",
                "meaning_ko": "집에서 다른 사람들과 시간을 보내며 기억이 남았던 때를 떠올려 보세요. 어떤 일이 있었고, 자신에게 어떤 의미였는지 설명해 주세요.",
                "answer_task": "The same home-based shared occasion and its personal significance."
            }
        ]
    },
]);
exports.homePack = {
    families: [...homeHistory.families, ...homeAdditions.families],
    variants: [...homeHistory.variants, ...homeAdditions.variants],
};
