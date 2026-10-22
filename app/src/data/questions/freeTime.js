"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.freeTimePack = void 0;
const pack_1 = require("./pack");
exports.freeTimePack = (0, pack_1.defineReviewedPack)('free_time', [
    {
        id: 'fam_free_time_day_off_routine', title_ko: '일정이 없는 날의 평소 일과', task_type: 'routine',
        answer_intent: 'Describe the usual flow of a day free of scheduled commitments, from morning through evening; not an ideal or exceptional holiday.',
        variants: [
            { id: 'var_free_time_day_off_routine_1', prompt_en: 'When you have a day with no scheduled commitments, how do you usually spend it? Take me through a typical day from morning to evening.',
                meaning_ko: '정해진 일정이 없는 날에는 보통 어떻게 시간을 보내나요? 아침부터 저녁까지 평소 일과를 설명해 주세요.', answer_task: 'Usual uncommitted day, in morning-to-evening order.' },
            { id: 'var_free_time_day_off_routine_2', prompt_en: 'Describe your usual routine on a day when your time is your own. What do you normally do as the day goes along?',
                meaning_ko: '시간을 자유롭게 쓸 수 있는 날의 평소 일과를 설명해 주세요. 하루 동안 보통 무엇을 하며 지내나요?', answer_task: 'The same ordinary free day and its sequence of activities.' },
        ],
    },
    {
        "id": "fam_free_time_friend_invitation",
        "title_ko": "친구에게 함께할 활동 제안하기",
        "task_type": "roleplay",
        "answer_intent": "Invite a friend to a free-time activity, suggest a time and place, and check availability; no acceptance or fixed activity is assumed.",
        "variants": [
            {
                "id": "var_free_time_friend_invitation_1",
                "prompt_en": "You would like to do a free-time activity with a friend. Speak to the friend, invite them, suggest a time and place, and ask whether they can join you.",
                "meaning_ko": "여가 활동을 친구와 함께하고 싶습니다. 친구에게 직접 말하듯 초대하고 시간과 장소를 제안한 뒤 함께할 수 있는지 물어보세요.",
                "answer_task": "Invitation roleplay: propose an activity, time and place, then ask if the friend can join."
            },
            {
                "id": "var_free_time_friend_invitation_2",
                "prompt_en": "Imagine inviting a friend to spend some free time doing an activity together. Tell them your idea, propose when and where to meet, and check if they are available.",
                "meaning_ko": "친구에게 여가 시간을 함께 보내자고 제안하는 상황입니다. 활동 계획과 만날 시간·장소를 말하고 친구가 가능한지 확인해 주세요.",
                "answer_task": "The same free-time invitation, proposed meeting details and availability question."
            }
        ]
    },
    {
        "id": "fam_free_time_self_introduction",
        "title_ko": "나의 일상과 관심사 소개",
        "task_type": "description",
        "answer_intent": "Introduce oneself through current everyday life and one free-time interest; no occupation, age or identifying details required.",
        "variants": [
            {
                "id": "var_free_time_self_introduction_1",
                "prompt_en": "Introduce yourself by describing what your everyday life is like and one thing you enjoy doing in your free time.",
                "meaning_ko": "평소 어떤 일상을 보내는지와 여가 시간에 즐기는 것 한 가지를 이야기하며 자신을 소개해 주세요.",
                "answer_task": "Self-introduction through everyday life and one free-time interest."
            },
            {
                "id": "var_free_time_self_introduction_2",
                "prompt_en": "Help me get to know you. Tell me about your usual daily life and an activity you like to do when you have time to yourself.",
                "meaning_ko": "자신을 알 수 있도록 평소 일상과 자유로운 시간에 즐겨 하는 활동 한 가지를 이야기해 주세요.",
                "answer_task": "The same personal introduction, usual daily life and one enjoyable activity."
            }
        ]
    },
    {
        "id": "fam_free_time_leisure_change",
        "title_ko": "어릴 때와 지금의 여가 변화",
        "task_type": "change_over_time",
        "answer_intent": "Describe one change in free-time activities from a younger age to now and what the change means for daily life.",
        "variants": [
            {
                "id": "var_free_time_leisure_change_1",
                "prompt_en": "Describe one way your free-time activities have changed since you were younger. What did you do then, what do you do now, and what does this change mean for your daily life?",
                "meaning_ko": "어릴 때와 비교해 여가 활동이 달라진 점 한 가지를 설명해 주세요. 당시와 지금 각각 무엇을 하며, 그 변화가 일상에 어떤 의미인가요?",
                "answer_task": "One personal leisure change: younger-age activity, current activity and daily significance."
            },
            {
                "id": "var_free_time_leisure_change_2",
                "prompt_en": "Think of something about the way you spend free time that is different from when you were younger. Compare then and now, and explain the effect on your life today.",
                "meaning_ko": "어릴 때와 지금 여가 시간을 보내는 방식에서 달라진 점 한 가지를 떠올려 보세요. 이전과 현재를 비교하고 지금의 생활에 미친 영향을 설명해 주세요.",
                "answer_task": "The same younger-to-current leisure change and its present-day effect."
            }
        ]
    },
    {
        "id": "fam_free_time_persuade_shared_activity",
        "title_ko": "망설이는 친구에게 활동 제안하기",
        "task_type": "roleplay",
        "answer_intent": "Propose an easy shared activity to a friend who hesitates to go out, acknowledge the concern and offer a compromise.",
        "variants": [
            {
                "id": "var_free_time_persuade_shared_activity_1",
                "prompt_en": "Imagine a friend is hesitant to go out because they feel tired. Speak to the friend, suggest an easy activity together, acknowledge their concern and offer a compromise.",
                "meaning_ko": "친구가 피곤해서 외출을 망설이고 있습니다. 함께 할 가벼운 활동을 제안하고 친구의 걱정을 배려하는 절충안을 말해 주세요.",
                "answer_task": "Propose an easy shared activity to a friend who hesitates to go out, acknowledge the concern and offer a compromise."
            },
            {
                "id": "var_free_time_persuade_shared_activity_2",
                "prompt_en": "Your friend feels tired and is unsure about going out. Speak to the friend, propose a low-effort activity and suggest a compromise that respects their concern.",
                "meaning_ko": "친구가 피곤해서 나갈지 고민 중입니다. 친구에게 부담이 적은 활동을 제안하고 걱정을 고려한 절충안을 이야기해 주세요.",
                "answer_task": "Propose an easy shared activity to a friend who hesitates to go out, acknowledge the concern and offer a compromise."
            }
        ]
    }
]);
