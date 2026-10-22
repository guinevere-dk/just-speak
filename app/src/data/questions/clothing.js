"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clothingPack = void 0;
const pack_1 = require("./pack");
// Original app-authored practice content; not official or reconstructed exam questions.
exports.clothingPack = (0, pack_1.defineReviewedPack)('clothing', [
    {
        "id": "fam_clothing_clothing_choice_routine",
        "title_ko": "옷을 고르는 평소 과정",
        "task_type": "routine",
        "answer_intent": "Describe the usual process of choosing an outfit with weather and occasion in mind.",
        "variants": [
            {
                "id": "var_clothing_clothing_choice_routine_1",
                "prompt_en": "How do you usually decide what to wear? Describe your steps, including how you consider the weather and the occasion.",
                "meaning_ko": "보통 입을 옷을 어떻게 결정하나요? 날씨와 상황을 고려하는 과정을 포함해 순서대로 설명해 주세요.",
                "answer_task": "Describe the usual process of choosing an outfit with weather and occasion in mind."
            },
            {
                "id": "var_clothing_clothing_choice_routine_2",
                "prompt_en": "Walk me through choosing an outfit on a typical day. How do the weather and your plans affect your decisions?",
                "meaning_ko": "평소 하루의 옷을 고르는 과정을 말해 주세요. 날씨와 일정은 선택에 어떤 영향을 주나요?",
                "answer_task": "Describe the usual process of choosing an outfit with weather and occasion in mind."
            }
        ]
    },
    {
        "id": "fam_clothing_special_outfit_experience",
        "title_ko": "특별한 날의 옷 선택",
        "task_type": "experience",
        "answer_intent": "Recount choosing an outfit for a particular occasion, the decision process and the result.",
        "variants": [
            {
                "id": "var_clothing_special_outfit_experience_1",
                "prompt_en": "Tell me about choosing clothes for a special occasion. What was the event, how did you decide what to wear, and how did it turn out?",
                "meaning_ko": "특별한 날에 입을 옷을 골랐던 경험을 말해 주세요. 어떤 행사였고 어떻게 결정했으며 결과는 어땠나요?",
                "answer_task": "Recount choosing an outfit for a particular occasion, the decision process and the result."
            },
            {
                "id": "var_clothing_special_outfit_experience_2",
                "prompt_en": "Describe a time you put extra thought into an outfit for an occasion. Explain the occasion, your choice and how you felt wearing it.",
                "meaning_ko": "어떤 자리에 입을 옷을 특별히 고민했던 일을 설명해 주세요. 자리와 옷의 선택, 입었을 때의 느낌을 이야기해 주세요.",
                "answer_task": "Recount choosing an outfit for a particular occasion, the decision process and the result."
            }
        ]
    },
    {
        "id": "fam_clothing_style_change",
        "title_ko": "옷차림의 변화",
        "task_type": "change_over_time",
        "answer_intent": "Compare the learner's earlier and current clothing style and explain the reason and effect.",
        "variants": [
            {
                "id": "var_clothing_style_change_1",
                "prompt_en": "How has your clothing style changed over time? Describe what you wore earlier and wear now, what caused the change and how it affects daily life.",
                "meaning_ko": "시간이 지나며 옷차림이 어떻게 달라졌나요? 이전과 지금의 옷, 변화의 이유와 일상에 미치는 영향을 설명해 주세요.",
                "answer_task": "Compare the learner's earlier and current clothing style and explain the reason and effect."
            },
            {
                "id": "var_clothing_style_change_2",
                "prompt_en": "Compare your past and present style of dress. What changed, what caused it and how has it affected your everyday comfort or choices?",
                "meaning_ko": "과거와 현재의 옷차림을 비교해 주세요. 무엇이 왜 달라졌고, 일상의 편안함이나 선택에 어떤 영향을 주었나요?",
                "answer_task": "Compare the learner's earlier and current clothing style and explain the reason and effect."
            }
        ]
    },
    {
        "id": "fam_clothing_repair_or_replace_opinion",
        "title_ko": "옷 수선을 장려하는 것에 대한 의견",
        "task_type": "opinion",
        "answer_intent": "Give an opinion on encouraging clothing repair rather than immediate replacement, with reasons and a limitation.",
        "variants": [
            {
                "id": "var_clothing_repair_or_replace_opinion_1",
                "prompt_en": "Should people be encouraged to repair clothes before replacing them? Explain your view, reasons and one situation where repair may be difficult.",
                "meaning_ko": "옷을 바로 새로 사기 전에 수선하도록 장려해야 할까요? 의견과 이유, 수선이 어려울 수 있는 상황 한 가지를 설명해 주세요.",
                "answer_task": "Give an opinion on encouraging clothing repair rather than immediate replacement, with reasons and a limitation."
            },
            {
                "id": "var_clothing_repair_or_replace_opinion_2",
                "prompt_en": "What do you think about encouraging people to mend clothing instead of immediately buying replacements? Give reasons and discuss one limitation.",
                "meaning_ko": "옷을 곧바로 새로 사는 대신 고쳐 입도록 권하는 것에 대해 어떻게 생각하나요? 근거와 한계 한 가지를 말해 주세요.",
                "answer_task": "Give an opinion on encouraging clothing repair rather than immediate replacement, with reasons and a limitation."
            }
        ]
    }
]);
