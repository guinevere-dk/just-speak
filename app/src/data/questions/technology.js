"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.technologyPack = void 0;
const pack_1 = require("./pack");
exports.technologyPack = (0, pack_1.defineReviewedPack)('technology', [
    {
        id: 'fam_technology_useful_app', title_ko: '일상에 도움이 되는 앱', task_type: 'description',
        answer_intent: 'Describe one useful app, how the learner uses it and its everyday benefit; no change-over-time or technical expertise required.',
        variants: [
            { id: 'var_technology_useful_app_1', prompt_en: 'Tell me about an app that is useful in your daily life. What does it do, how do you use it, and why is it helpful?',
                meaning_ko: '일상생활에 도움이 되는 앱 하나를 이야기해 주세요. 어떤 기능이 있고, 어떻게 사용하며, 왜 도움이 되나요?', answer_task: 'One useful app: function, personal use and everyday benefit.' },
            { id: 'var_technology_useful_app_2', prompt_en: 'Describe an app you use to make everyday life easier. Explain its main features and how they help you with something you do.',
                meaning_ko: '일상을 편하게 해 주는 앱 하나를 묘사해 주세요. 주요 기능과 그 기능이 자신의 활동에 어떻게 도움이 되는지 설명해 주세요.', answer_task: 'The same app, its useful features and the learner\'s use of them.' },
        ],
    },
    {
        id: 'fam_technology_device_problem', title_ko: '기기나 앱의 문제에 대응한 경험', task_type: 'problem_solution',
        answer_intent: 'Recount one device or app malfunction, the response and outcome; no successful repair or technical knowledge required.',
        variants: [
            { id: 'var_technology_device_problem_1', prompt_en: 'Tell me about a time a device or app did not work as expected. What was the problem, and what did you do about it?',
                meaning_ko: '기기나 앱이 예상대로 작동하지 않았던 경험을 이야기해 주세요. 무엇이 문제였고, 어떻게 대응했나요?', answer_task: 'One device or app malfunction and the learner\'s response.' },
            { id: 'var_technology_device_problem_2', prompt_en: 'Describe a problem you had while using a device or app. Explain what went wrong, how you handled it, and what happened afterward.',
                meaning_ko: '기기나 앱을 사용하다 겪은 문제를 설명해 주세요. 무엇이 잘못되었고, 어떻게 대응했으며, 그 후에는 어떻게 되었나요?', answer_task: 'The same malfunction, response and outcome.' },
        ],
    },
]);
