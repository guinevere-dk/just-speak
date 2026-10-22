"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cookingPack = void 0;
const pack_1 = require("./pack");
// Original app-authored practice content; not official or reconstructed exam questions.
exports.cookingPack = (0, pack_1.defineReviewedPack)('cooking', [
    {
        "id": "fam_cooking_dish_preparation_process",
        "title_ko": "음식 하나를 만드는 과정",
        "task_type": "routine",
        "answer_intent": "Explain the ingredients and usual preparation sequence for one dish.",
        "variants": [
            {
                "id": "var_cooking_dish_preparation_process_1",
                "prompt_en": "Describe how you usually make one dish you know. What ingredients do you use, and what steps do you follow?",
                "meaning_ko": "만들 줄 아는 음식 하나의 조리 과정을 설명해 주세요. 어떤 재료를 쓰고 어떤 순서로 만드나요?",
                "answer_task": "Explain the ingredients and usual preparation sequence for one dish."
            },
            {
                "id": "var_cooking_dish_preparation_process_2",
                "prompt_en": "Walk me through preparing a familiar dish, from getting the ingredients ready to serving it.",
                "meaning_ko": "익숙한 음식 하나를 만드는 과정을 재료 준비부터 완성까지 차례로 말해 주세요.",
                "answer_task": "Explain the ingredients and usual preparation sequence for one dish."
            }
        ]
    },
    {
        "id": "fam_cooking_first_attempt",
        "title_ko": "처음 요리해 본 경험",
        "task_type": "experience",
        "answer_intent": "Recount the first attempt at making a particular dish, what happened and the result.",
        "variants": [
            {
                "id": "var_cooking_first_attempt_1",
                "prompt_en": "Tell me about the first time you tried to make a particular dish. Why did you try it, what happened, and how did it turn out?",
                "meaning_ko": "어떤 음식을 처음 만들어 본 경험을 말해 주세요. 왜 도전했고, 어떤 일이 있었으며, 결과는 어땠나요?",
                "answer_task": "Recount the first attempt at making a particular dish, what happened and the result."
            },
            {
                "id": "var_cooking_first_attempt_2",
                "prompt_en": "Describe your first attempt at cooking a dish. Explain what led you to try it, the process and the outcome.",
                "meaning_ko": "음식 하나를 처음 요리했던 일을 설명해 주세요. 만들게 된 계기와 과정, 결과를 이야기해 주세요.",
                "answer_task": "Recount the first attempt at making a particular dish, what happened and the result."
            }
        ]
    },
    {
        "id": "fam_cooking_meal_sensory_description",
        "title_ko": "음식의 모습과 맛 묘사",
        "task_type": "description",
        "answer_intent": "Describe a familiar meal through its appearance, smell, taste and texture.",
        "variants": [
            {
                "id": "var_cooking_meal_sensory_description_1",
                "prompt_en": "Describe a meal you know well. What does it look and smell like, and how would you describe its taste and texture?",
                "meaning_ko": "잘 아는 음식 한 끼를 설명해 주세요. 모양과 향은 어떻고, 맛과 식감은 어떻게 표현할 수 있나요?",
                "answer_task": "Describe a familiar meal through its appearance, smell, taste and texture."
            },
            {
                "id": "var_cooking_meal_sensory_description_2",
                "prompt_en": "Tell me what a familiar meal is like using its appearance, aroma, flavor and texture.",
                "meaning_ko": "익숙한 음식 한 끼의 모습과 향, 맛, 식감을 말해 주세요.",
                "answer_task": "Describe a familiar meal through its appearance, smell, taste and texture."
            }
        ]
    },
    {
        "id": "fam_cooking_school_skills_opinion",
        "title_ko": "학교의 기본 요리 교육에 대한 의견",
        "task_type": "opinion",
        "answer_intent": "Give an opinion on teaching basic cooking at school, supporting it with reasons and a practical challenge.",
        "variants": [
            {
                "id": "var_cooking_school_skills_opinion_1",
                "prompt_en": "Do you think schools should teach basic cooking skills? Explain your opinion, your reasons and one practical challenge.",
                "meaning_ko": "학교에서 기본 요리 기술을 가르쳐야 한다고 생각하나요? 의견과 이유, 현실적인 어려움 한 가지를 설명해 주세요.",
                "answer_task": "Give an opinion on teaching basic cooking at school, supporting it with reasons and a practical challenge."
            },
            {
                "id": "var_cooking_school_skills_opinion_2",
                "prompt_en": "What is your view on including basic cooking in school lessons? Support your view and discuss one difficulty in putting it into practice.",
                "meaning_ko": "학교 수업에 기본 요리를 포함하는 것에 대해 어떻게 생각하나요? 근거와 실행상의 어려움 한 가지를 말해 주세요.",
                "answer_task": "Give an opinion on teaching basic cooking at school, supporting it with reasons and a practical challenge."
            }
        ]
    }
]);
