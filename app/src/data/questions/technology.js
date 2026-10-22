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
    {
        "id": "fam_technology_app_inquiry",
        "title_ko": "앱 사용 전 필요한 정보 묻기",
        "task_type": "roleplay",
        "answer_intent": "Ask support three questions about a task-organizing app before trying it, covering features, cost and use across devices.",
        "variants": [
            {
                "id": "var_technology_app_inquiry_1",
                "prompt_en": "You are considering an app for organizing your tasks. Contact its support team and ask three questions: one about its features, one about cost, and one about using it on different devices.",
                "meaning_ko": "할 일을 정리하는 앱을 사용해 볼까 생각하고 있습니다. 고객지원 담당자에게 기능, 비용, 여러 기기에서의 사용에 관해 각각 하나씩 총 세 가지 질문을 해 주세요.",
                "answer_task": "App inquiry: three direct questions covering features, cost and multiple-device use."
            },
            {
                "id": "var_technology_app_inquiry_2",
                "prompt_en": "Imagine asking the support team about a task-planning app you may use. Ask one question about what it can do, one about payment, and one about access from more than one device.",
                "meaning_ko": "사용을 고려 중인 일정·할 일 정리 앱을 고객지원팀에 문의하는 상황입니다. 기능, 요금, 여러 기기에서의 접속에 관한 질문을 하나씩 해 주세요.",
                "answer_task": "The same task-organizing app inquiry with one question in each of the three specified areas."
            }
        ]
    },
    {
        "id": "fam_technology_privacy_tradeoff",
        "title_ko": "앱의 편리함과 개인정보에 대한 의견",
        "task_type": "opinion",
        "answer_intent": "Discuss the convenience/privacy tradeoff in everyday apps, explain a position, and suggest one precaution; no technical or legal expertise required.",
        "variants": [
            {
                "id": "var_technology_privacy_tradeoff_1",
                "prompt_en": "Some apps offer useful features in exchange for personal information. What should people consider before sharing it? Explain your view, discuss a benefit and a concern, and suggest one precaution.",
                "meaning_ko": "일부 앱은 개인정보를 제공받는 대신 편리한 기능을 제공합니다. 정보를 공유하기 전에 무엇을 고려해야 할까요? 자신의 의견과 이점·우려를 설명하고 주의할 점 한 가지를 제안해 주세요.",
                "answer_task": "App privacy opinion: a position, benefit, concern and one precaution."
            },
            {
                "id": "var_technology_privacy_tradeoff_2",
                "prompt_en": "How should people balance convenience and privacy when using apps that ask for personal information? Give your opinion, explain a possible advantage and risk, and recommend one way to be careful.",
                "meaning_ko": "개인정보를 요구하는 앱을 쓸 때 편리함과 사생활 보호를 어떻게 조절해야 할까요? 의견과 가능한 장점·위험을 설명하고 주의할 방법 한 가지를 권해 주세요.",
                "answer_task": "The same everyday app convenience/privacy tradeoff and one practical precaution."
            }
        ]
    },
    {
        "id": "fam_technology_communication_change",
        "title_ko": "연락하는 방식의 변화",
        "task_type": "change_over_time",
        "answer_intent": "Explain a change in how the learner keeps in contact with people, contrasting an earlier period with now and its effect; no particular device is assumed.",
        "variants": [
            {
                "id": "var_technology_communication_change_1",
                "prompt_en": "How has the way you keep in touch with people changed from an earlier period in your life to now? Describe what you did before, what you do now, and how the change affects you.",
                "meaning_ko": "예전과 지금을 비교하면 사람들과 연락하는 방식이 어떻게 달라졌나요? 이전 방식과 현재 방식, 그 변화가 자신에게 미친 영향을 설명해 주세요.",
                "answer_task": "Personal communication change: earlier method, current method and its effect."
            },
            {
                "id": "var_technology_communication_change_2",
                "prompt_en": "Think about how you communicated with people earlier in your life and how you communicate today. What has changed, and what difference has it made to your daily life?",
                "meaning_ko": "예전에 사람들과 소통하던 방식과 오늘날의 방식을 떠올려 보세요. 무엇이 바뀌었고, 그 변화가 일상에 어떤 차이를 만들었나요?",
                "answer_task": "The same earlier-to-current communication change and its everyday impact."
            }
        ]
    },
]);
