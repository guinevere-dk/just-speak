"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.exercisePack = void 0;
const pack_1 = require("./pack");
exports.exercisePack = (0, pack_1.defineReviewedPack)('exercise', [
    {
        id: 'fam_exercise_regular_activity', title_ko: '평소 몸을 움직이는 활동', task_type: 'routine',
        answer_intent: 'Describe a physical activity done regularly, including when, where and the usual session; walking or stretching qualifies.',
        variants: [
            { id: 'var_exercise_regular_activity_1', prompt_en: 'Tell me about a physical activity you do regularly, such as walking or stretching. When and where do you do it, and what is a typical session like?',
                meaning_ko: '걷기나 스트레칭처럼 평소에 몸을 움직이는 활동을 이야기해 주세요. 언제 어디서 하고, 보통 어떻게 진행하나요?', answer_task: 'One regular physical activity: setting, timing and typical session.' },
            { id: 'var_exercise_regular_activity_2', prompt_en: 'Describe your routine for one activity that keeps you moving. Explain when you do it, where you do it, and what you usually do during it.',
                meaning_ko: '몸을 움직이기 위해 하는 활동 하나의 평소 방식을 설명해 주세요. 언제 어디서 하며, 활동 중에는 보통 무엇을 하나요?', answer_task: 'The same physical activity and its usual time, place and steps.' },
        ],
    },
    {
        id: 'fam_exercise_first_try', title_ko: '새로운 운동을 처음 해 본 경험', task_type: 'experience',
        answer_intent: 'Recount the first attempt at one physical activity, what happened and how it felt; no continuing routine or achievement required.',
        variants: [
            { id: 'var_exercise_first_try_1', prompt_en: 'Think of the first time you tried a new physical activity. What did you try, what happened, and how did you feel about it?',
                meaning_ko: '새로운 운동이나 신체 활동을 처음 해 본 때를 떠올려 보세요. 무엇을 시도했고, 어떤 일이 있었으며, 기분은 어땠나요?', answer_task: 'One first attempt at a physical activity, events and feelings.' },
            { id: 'var_exercise_first_try_2', prompt_en: 'Tell me about your first experience with an exercise or physical activity. Describe that occasion and your reaction to trying it.',
                meaning_ko: '운동이나 신체 활동을 처음 해 본 경험을 이야기해 주세요. 당시 상황과 직접 해 보면서 느낀 점을 설명해 주세요.', answer_task: 'The same first activity experience and personal reaction.' },
        ],
    },
    {
        "id": "fam_exercise_class_inquiry",
        "title_ko": "운동 수업 정보 묻기",
        "task_type": "roleplay",
        "answer_intent": "Ask an exercise-class organizer three questions before joining; neither gym membership nor athletic experience is assumed.",
        "variants": [
            {
                "id": "var_exercise_class_inquiry_1",
                "prompt_en": "You are thinking about joining an exercise class. Speak to the organizer and ask three questions to find out whether the class would suit you.",
                "meaning_ko": "운동 수업에 참여할까 생각하고 있습니다. 담당자에게 직접 말하듯 자신에게 맞는 수업인지 알아보기 위한 질문 세 가지를 해 주세요.",
                "answer_task": "Exercise class inquiry: three questions to the organizer about joining."
            },
            {
                "id": "var_exercise_class_inquiry_2",
                "prompt_en": "Imagine asking about an exercise class you may join. Ask the person running it three questions that would help you decide.",
                "meaning_ko": "참여를 고려 중인 운동 수업을 문의하는 상황입니다. 참여 여부를 결정하는 데 도움이 될 질문 세 가지를 수업 담당자에게 해 주세요.",
                "answer_task": "The same possible class enrollment and three information-seeking questions."
            }
        ]
    },
]);
