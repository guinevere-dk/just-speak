"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.peoplePack = void 0;
const pack_1 = require("./pack");
// Original app-authored practice content; not official or reconstructed exam questions.
exports.peoplePack = (0, pack_1.defineReviewedPack)('people', [
    {
        "id": "fam_people_close_person_description",
        "title_ko": "가까운 사람의 특징",
        "task_type": "description",
        "answer_intent": "Describe a person the learner knows well, their qualities and how they know each other.",
        "variants": [
            {
                "id": "var_people_close_person_description_1",
                "prompt_en": "Describe someone you know well. How do you know this person, and what are they like?",
                "meaning_ko": "잘 아는 사람 한 명을 설명해 주세요. 어떻게 알게 된 사이이며, 어떤 사람인가요?",
                "answer_task": "Describe a person the learner knows well, their qualities and how they know each other."
            },
            {
                "id": "var_people_close_person_description_2",
                "prompt_en": "Tell me about a person you are close to. Explain your relationship and describe their personality.",
                "meaning_ko": "가까운 사람 한 명에 대해 말해 주세요. 어떤 관계이며 성격은 어떤지 설명해 주세요.",
                "answer_task": "Describe a person the learner knows well, their qualities and how they know each other."
            }
        ]
    },
    {
        "id": "fam_people_helpful_advice_experience",
        "title_ko": "도움이 된 조언",
        "task_type": "experience",
        "answer_intent": "Recount receiving helpful advice, the situation, the action taken and its result.",
        "variants": [
            {
                "id": "var_people_helpful_advice_experience_1",
                "prompt_en": "Tell me about a time someone gave you helpful advice. What was happening, what did you do, and how did it turn out?",
                "meaning_ko": "누군가에게 도움이 되는 조언을 받았던 경험을 말해 주세요. 어떤 상황이었고, 무엇을 했으며, 결과는 어땠나요?",
                "answer_task": "Recount receiving helpful advice, the situation, the action taken and its result."
            },
            {
                "id": "var_people_helpful_advice_experience_2",
                "prompt_en": "Describe an occasion when advice from another person helped you. Explain the situation, your response and the outcome.",
                "meaning_ko": "다른 사람의 조언이 도움이 되었던 일을 설명해 주세요. 당시 상황과 자신의 행동, 결과를 이야기해 주세요.",
                "answer_task": "Recount receiving helpful advice, the situation, the action taken and its result."
            }
        ]
    },
    {
        "id": "fam_people_communication_preference",
        "title_ko": "연락 방식의 선호",
        "task_type": "preference_reason",
        "answer_intent": "Choose texting or voice calls for personal communication and explain personal reasons.",
        "variants": [
            {
                "id": "var_people_communication_preference_1",
                "prompt_en": "For keeping in touch with people, do you prefer text messages or voice calls? Explain your choice and reasons.",
                "meaning_ko": "사람들과 연락할 때 문자와 음성 통화 중 무엇을 더 좋아하나요? 선택과 이유를 설명해 주세요.",
                "answer_task": "Choose texting or voice calls for personal communication and explain personal reasons."
            },
            {
                "id": "var_people_communication_preference_2",
                "prompt_en": "Would you rather message people or call them when you want to stay in touch? Say which you prefer and why.",
                "meaning_ko": "안부를 주고받을 때 메시지와 전화 중 어느 쪽을 더 선호하나요? 그 이유를 말해 주세요.",
                "answer_task": "Choose texting or voice calls for personal communication and explain personal reasons."
            }
        ]
    },
    {
        "id": "fam_people_friendship_change",
        "title_ko": "친구 관계를 유지하는 방식의 변화",
        "task_type": "change_over_time",
        "answer_intent": "Compare how the learner maintained friendships earlier and now, and explain the effect.",
        "variants": [
            {
                "id": "var_people_friendship_change_1",
                "prompt_en": "How has the way you keep in touch with friends changed since you were younger? Describe then and now and the effect on your friendships.",
                "meaning_ko": "어릴 때와 지금 친구 관계를 유지하는 방식이 어떻게 달라졌나요? 이전과 지금, 그 변화의 영향을 설명해 주세요.",
                "answer_task": "Compare how the learner maintained friendships earlier and now, and explain the effect."
            },
            {
                "id": "var_people_friendship_change_2",
                "prompt_en": "Compare how you maintained friendships in the past with how you do it today. How has that change affected your relationships?",
                "meaning_ko": "과거와 현재 친구 관계를 유지하는 방법을 비교해 주세요. 변화가 관계에 어떤 영향을 주었나요?",
                "answer_task": "Compare how the learner maintained friendships earlier and now, and explain the effect."
            }
        ]
    }
]);
