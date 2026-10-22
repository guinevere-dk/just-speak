"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.celebrationsPack = void 0;
const pack_1 = require("./pack");
// Original app-authored practice content; not official or reconstructed exam questions.
exports.celebrationsPack = (0, pack_1.defineReviewedPack)('celebrations', [
    {
        "id": "fam_celebrations_annual_event_description",
        "title_ko": "해마다 열리는 행사",
        "task_type": "description",
        "answer_intent": "Describe a familiar annual festival or tradition, its setting and usual activities.",
        "variants": [
            {
                "id": "var_celebrations_annual_event_description_1",
                "prompt_en": "Describe an annual festival or tradition you know. When and where is it held, and what do people usually do?",
                "meaning_ko": "알고 있는 연례 축제나 전통 행사를 설명해 주세요. 언제 어디서 열리고, 사람들은 보통 무엇을 하나요?",
                "answer_task": "Describe a familiar annual festival or tradition, its setting and usual activities."
            },
            {
                "id": "var_celebrations_annual_event_description_2",
                "prompt_en": "Tell me about an event people celebrate each year. Explain its usual setting and the activities people take part in.",
                "meaning_ko": "사람들이 해마다 기념하는 행사 하나를 말해 주세요. 보통의 장소와 사람들이 참여하는 활동을 설명해 주세요.",
                "answer_task": "Describe a familiar annual festival or tradition, its setting and usual activities."
            }
        ]
    },
    {
        "id": "fam_celebrations_festival_memory",
        "title_ko": "축제에서의 기억",
        "task_type": "experience",
        "answer_intent": "Recount a particular public festival visit, events and personal reaction.",
        "variants": [
            {
                "id": "var_celebrations_festival_memory_1",
                "prompt_en": "Tell me about a public festival you attended on a particular occasion. What happened there, and how did you feel?",
                "meaning_ko": "공개 축제에 참여했던 한 번의 경험을 말해 주세요. 그곳에서 어떤 일이 있었고 어떤 기분이 들었나요?",
                "answer_task": "Recount a particular public festival visit, events and personal reaction."
            },
            {
                "id": "var_celebrations_festival_memory_2",
                "prompt_en": "Describe a memorable visit to a festival open to the public. Explain what you did, what stood out and your reaction.",
                "meaning_ko": "누구나 참여할 수 있는 축제에 갔던 기억을 설명해 주세요. 무엇을 했고 어떤 점이 인상적이었으며 어떻게 느꼈나요?",
                "answer_task": "Recount a particular public festival visit, events and personal reaction."
            }
        ]
    },
    {
        "id": "fam_celebrations_celebrations_change",
        "title_ko": "기념하는 방식의 변화",
        "task_type": "change_over_time",
        "answer_intent": "Compare the same kind of celebration earlier and now and explain its effect.",
        "variants": [
            {
                "id": "var_celebrations_celebrations_change_1",
                "prompt_en": "Choose one kind of celebration. How was it celebrated in the past, how is it celebrated now, and what effect has the change had?",
                "meaning_ko": "기념일이나 행사 한 종류를 골라 주세요. 과거와 지금 기념하는 방식은 어떻게 다르고, 변화는 어떤 영향을 주었나요?",
                "answer_task": "Compare the same kind of celebration earlier and now and explain its effect."
            },
            {
                "id": "var_celebrations_celebrations_change_2",
                "prompt_en": "Compare earlier and current ways of marking the same special occasion. Explain what changed and how people experience it differently.",
                "meaning_ko": "같은 종류의 특별한 날을 예전과 지금 어떻게 기념하는지 비교해 주세요. 무엇이 달라졌고 사람들의 경험은 어떻게 달라졌나요?",
                "answer_task": "Compare the same kind of celebration earlier and now and explain its effect."
            }
        ]
    },
    {
        "id": "fam_celebrations_inclusive_event_opinion",
        "title_ko": "여러 성향이 함께 즐기는 행사",
        "task_type": "opinion",
        "answer_intent": "Give a view on including people who prefer quieter activities at public events, a barrier and two practical adjustments.",
        "variants": [
            {
                "id": "var_celebrations_inclusive_event_opinion_1",
                "prompt_en": "How can public events include people who prefer quieter activities? Explain your view, one barrier and two practical adjustments.",
                "meaning_ko": "공개 행사에서 조용한 활동을 선호하는 사람도 함께 즐기려면 어떻게 해야 할까요? 의견과 장애물 한 가지, 현실적인 조정 방법 두 가지를 말해 주세요.",
                "answer_task": "Give a view on including people who prefer quieter activities at public events, a barrier and two practical adjustments."
            },
            {
                "id": "var_celebrations_inclusive_event_opinion_2",
                "prompt_en": "What should organizers do so that people who enjoy quieter activities can take part in public events? Discuss one difficulty and suggest two practical changes.",
                "meaning_ko": "조용한 활동을 즐기는 사람도 공개 행사에 참여하도록 주최자는 무엇을 해야 할까요? 어려움 한 가지와 현실적인 변화 두 가지를 제안해 주세요.",
                "answer_task": "Give a view on including people who prefer quieter activities at public events, a barrier and two practical adjustments."
            }
        ]
    }
]);
