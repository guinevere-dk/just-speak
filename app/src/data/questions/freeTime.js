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
]);
