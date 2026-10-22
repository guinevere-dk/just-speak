"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.environmentPack = void 0;
const pack_1 = require("./pack");
// Original app-authored practice content; not official or reconstructed exam questions.
exports.environmentPack = (0, pack_1.defineReviewedPack)('environment', [
    {
        "id": "fam_environment_recycling_routine",
        "title_ko": "생활 속 분리배출 순서",
        "task_type": "routine",
        "answer_intent": "Describe the learner's own routine for preparing, sorting and taking out recyclables without asserting universal local rules.",
        "variants": [
            {
                "id": "var_environment_recycling_routine_1",
                "prompt_en": "Describe how you usually handle recyclable items where you live. How do you prepare, sort and take them out?",
                "meaning_ko": "사는 곳에서 보통 재활용품을 어떻게 처리하나요? 준비하고 분류한 뒤 내놓는 과정을 설명해 주세요.",
                "answer_task": "Describe the learner's own routine for preparing, sorting and taking out recyclables without asserting universal local rules."
            },
            {
                "id": "var_environment_recycling_routine_2",
                "prompt_en": "Walk me through your household recycling routine, from preparing used items to putting them in the appropriate place.",
                "meaning_ko": "사용한 물건을 준비하는 것부터 알맞은 곳에 내놓는 것까지 가정의 분리배출 순서를 말해 주세요.",
                "answer_task": "Describe the learner's own routine for preparing, sorting and taking out recyclables without asserting universal local rules."
            }
        ]
    },
    {
        "id": "fam_environment_shared_space_improvement",
        "title_ko": "공용 공간을 개선한 경험",
        "task_type": "experience",
        "answer_intent": "Recount an outdoor shared-space improvement by the learner or someone they know, the actions and results.",
        "variants": [
            {
                "id": "var_environment_shared_space_improvement_1",
                "prompt_en": "Tell me about a time you or someone you know helped improve a shared outdoor space. What needed attention, what was done, and what changed?",
                "meaning_ko": "자신이나 아는 사람이 공동으로 쓰는 야외 공간을 개선한 경험을 말해 주세요. 무엇이 필요했고 어떤 일을 했으며 무엇이 달라졌나요?",
                "answer_task": "Recount an outdoor shared-space improvement by the learner or someone they know, the actions and results."
            },
            {
                "id": "var_environment_shared_space_improvement_2",
                "prompt_en": "Describe an occasion when you or a person you know made a shared outdoor area better. Explain the situation, actions and result.",
                "meaning_ko": "자신이나 아는 사람이 공용 야외 공간을 더 좋게 만든 일을 설명해 주세요. 상황과 행동, 결과를 이야기해 주세요.",
                "answer_task": "Recount an outdoor shared-space improvement by the learner or someone they know, the actions and results."
            }
        ]
    },
    {
        "id": "fam_environment_habit_change",
        "title_ko": "쓰레기를 줄이는 습관의 변화",
        "task_type": "change_over_time",
        "answer_intent": "Compare one personal waste-reducing habit before and now, and explain the effect.",
        "variants": [
            {
                "id": "var_environment_habit_change_1",
                "prompt_en": "Describe one change you have made to reduce waste in daily life. What did you do before, what do you do now, and what difference has it made?",
                "meaning_ko": "일상에서 쓰레기를 줄이기 위해 바꾼 습관 하나를 설명해 주세요. 이전과 지금은 무엇을 하고, 어떤 차이가 생겼나요?",
                "answer_task": "Compare one personal waste-reducing habit before and now, and explain the effect."
            },
            {
                "id": "var_environment_habit_change_2",
                "prompt_en": "Compare an earlier habit with a current one that helps you produce less waste. Explain the change and its effect on your everyday life.",
                "meaning_ko": "쓰레기를 덜 만들게 된 현재 습관과 이전 습관을 비교해 주세요. 변화와 일상에 미친 영향을 설명해 주세요.",
                "answer_task": "Compare one personal waste-reducing habit before and now, and explain the effect."
            }
        ]
    },
    {
        "id": "fam_environment_reusable_packaging_opinion",
        "title_ko": "재사용 포장 정책에 대한 의견",
        "task_type": "opinion",
        "answer_intent": "Give a view on shops encouraging reusable packaging, with benefits, a drawback and a practical approach.",
        "variants": [
            {
                "id": "var_environment_reusable_packaging_opinion_1",
                "prompt_en": "What do you think about shops encouraging reusable packaging? Discuss a benefit, a drawback and a practical way to make it work.",
                "meaning_ko": "가게가 재사용 포장을 장려하는 것에 대해 어떻게 생각하나요? 장점과 단점, 현실적인 실행 방법을 말해 주세요.",
                "answer_task": "Give a view on shops encouraging reusable packaging, with benefits, a drawback and a practical approach."
            },
            {
                "id": "var_environment_reusable_packaging_opinion_2",
                "prompt_en": "Should stores encourage customers to use reusable packaging? Explain your view, one advantage, one difficulty and a workable approach.",
                "meaning_ko": "가게에서 고객의 재사용 포장을 권장해야 할까요? 의견과 이점 한 가지, 어려움 한 가지, 실행 가능한 방식을 설명해 주세요.",
                "answer_task": "Give a view on shops encouraging reusable packaging, with benefits, a drawback and a practical approach."
            }
        ]
    }
]);
