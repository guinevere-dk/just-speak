"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.restaurantsPack = void 0;
const pack_1 = require("./pack");
// Original app-authored practice content; not official or reconstructed exam questions.
exports.restaurantsPack = (0, pack_1.defineReviewedPack)('restaurants', [
    {
        "id": "fam_restaurants_restaurant_description",
        "title_ko": "익숙한 식당 소개",
        "task_type": "description",
        "answer_intent": "Describe a familiar restaurant, its menu, dining atmosphere and service.",
        "variants": [
            {
                "id": "var_restaurants_restaurant_description_1",
                "prompt_en": "Describe a restaurant you know well. What food does it serve, what is the dining atmosphere like, and how is the service?",
                "meaning_ko": "잘 아는 식당을 설명해 주세요. 어떤 음식을 팔며 식사 분위기와 서비스는 어떤가요?",
                "answer_task": "Describe a familiar restaurant, its menu, dining atmosphere and service."
            },
            {
                "id": "var_restaurants_restaurant_description_2",
                "prompt_en": "Tell me about a familiar restaurant, focusing on its menu, the atmosphere during a meal and the way customers are served.",
                "meaning_ko": "익숙한 식당의 메뉴와 식사할 때의 분위기, 손님을 응대하는 방식을 말해 주세요.",
                "answer_task": "Describe a familiar restaurant, its menu, dining atmosphere and service."
            }
        ]
    },
    {
        "id": "fam_restaurants_memorable_meal_experience",
        "title_ko": "기억에 남는 외식",
        "task_type": "experience",
        "answer_intent": "Recount a particular restaurant meal, the occasion, what stood out and why it was memorable.",
        "variants": [
            {
                "id": "var_restaurants_memorable_meal_experience_1",
                "prompt_en": "Tell me about a memorable meal at a restaurant. What was the occasion, what happened, and why do you remember it?",
                "meaning_ko": "식당에서 했던 기억에 남는 식사를 말해 주세요. 어떤 자리였고, 무슨 일이 있었으며, 왜 기억에 남나요?",
                "answer_task": "Recount a particular restaurant meal, the occasion, what stood out and why it was memorable."
            },
            {
                "id": "var_restaurants_memorable_meal_experience_2",
                "prompt_en": "Describe one restaurant visit you still remember for its meal. Explain the occasion, what stood out and why you remember it.",
                "meaning_ko": "식사 때문에 지금도 기억나는 식당 방문을 설명해 주세요. 방문한 계기와 인상적인 일, 기억에 남는 이유를 이야기해 주세요.",
                "answer_task": "Recount a particular restaurant meal, the occasion, what stood out and why it was memorable."
            }
        ]
    },
    {
        "id": "fam_restaurants_wrong_order_request",
        "title_ko": "잘못 나온 음식에 대해 요청하기",
        "task_type": "roleplay",
        "answer_intent": "Tell restaurant staff that the wrong meal arrived, explain the mismatch and request a correction.",
        "variants": [
            {
                "id": "var_restaurants_wrong_order_request_1",
                "prompt_en": "Imagine a server brings a meal you did not order. Speak to the server, explain what you ordered and ask for the mistake to be corrected.",
                "meaning_ko": "주문하지 않은 음식이 나온 상황입니다. 직원에게 무엇을 주문했는지 설명하고 잘못된 주문을 바로잡아 달라고 요청해 주세요.",
                "answer_task": "Tell restaurant staff that the wrong meal arrived, explain the mismatch and request a correction."
            },
            {
                "id": "var_restaurants_wrong_order_request_2",
                "prompt_en": "At a restaurant, the food brought to your table is different from your order. Speak to the staff, explain the mix-up and request the correct meal.",
                "meaning_ko": "식당에서 주문한 것과 다른 음식이 나왔습니다. 직원에게 착오를 설명하고 주문한 음식으로 바꿔 달라고 요청해 주세요.",
                "answer_task": "Tell restaurant staff that the wrong meal arrived, explain the mismatch and request a correction."
            }
        ]
    },
    {
        "id": "fam_restaurants_dining_setting_preference",
        "title_ko": "식당 분위기의 선호",
        "task_type": "preference_reason",
        "answer_intent": "Choose a quiet small restaurant or a lively busy restaurant and give personal reasons.",
        "variants": [
            {
                "id": "var_restaurants_dining_setting_preference_1",
                "prompt_en": "Do you prefer small, quiet restaurants or busy, lively ones? Explain which setting suits you and why.",
                "meaning_ko": "작고 조용한 식당과 붐비고 활기찬 식당 중 어디를 더 좋아하나요? 자신에게 맞는 분위기와 이유를 설명해 주세요.",
                "answer_task": "Choose a quiet small restaurant or a lively busy restaurant and give personal reasons."
            },
            {
                "id": "var_restaurants_dining_setting_preference_2",
                "prompt_en": "Would you rather eat in a quiet little restaurant or a lively crowded one? Tell me your preference and reasons.",
                "meaning_ko": "조용한 작은 식당과 북적이는 활기찬 식당 중 어디서 식사하고 싶나요? 선호와 이유를 말해 주세요.",
                "answer_task": "Choose a quiet small restaurant or a lively busy restaurant and give personal reasons."
            }
        ]
    }
]);
