"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cafesPack = void 0;
const pack_1 = require("./pack");
exports.cafesPack = (0, pack_1.defineReviewedPack)('cafes', [
    {
        id: 'fam_cafes_familiar_place', title_ko: '가본 카페의 공간과 분위기', task_type: 'description',
        answer_intent: 'Describe one cafe the learner has visited, focusing on the space and atmosphere; no regular visits assumed.',
        variants: [
            { id: 'var_cafes_familiar_place_1', prompt_en: 'Describe a cafe you have been to. What does the space look like, and what kind of atmosphere does it have?',
                meaning_ko: '가본 카페 한 곳을 묘사해 주세요. 공간은 어떻게 생겼고 어떤 분위기인가요?', answer_task: 'One visited cafe: physical space and atmosphere.' },
            { id: 'var_cafes_familiar_place_2', prompt_en: 'Picture a cafe you know from a visit. Tell me about its layout, surroundings, and overall feel.',
                meaning_ko: '방문해서 알고 있는 카페 한 곳을 떠올려 보세요. 공간 배치와 주변 모습, 전반적인 느낌을 이야기해 주세요.', answer_task: 'The same visited cafe described through layout and atmosphere.' },
        ],
    },
    {
        id: 'fam_cafes_memorable_visit', title_ko: '기억에 남는 카페 방문', task_type: 'experience',
        answer_intent: 'Recount one memorable cafe visit, what happened and why the occasion stands out; no companion or problem required.',
        variants: [
            { id: 'var_cafes_memorable_visit_1', prompt_en: 'Tell me about a cafe visit you remember well. What happened during that visit, and why does it stand out?',
                meaning_ko: '기억에 남는 카페 방문을 이야기해 주세요. 그때 어떤 일이 있었고, 왜 특별히 기억에 남나요?', answer_task: 'One cafe visit: events and reason it is memorable.' },
            { id: 'var_cafes_memorable_visit_2', prompt_en: 'Think of a memorable occasion at a cafe. Describe how you spent your time there and what made that visit special.',
                meaning_ko: '카페에서 보낸 기억에 남는 한때를 떠올려 보세요. 그곳에서 무엇을 하며 시간을 보냈고, 왜 특별한 방문이었나요?', answer_task: 'The same cafe occasion, activities and personal significance.' },
        ],
    },
    {
        "id": "fam_cafes_place_order",
        "title_ko": "카페에서 음료 주문하기",
        "task_type": "roleplay",
        "answer_intent": "Order one drink directly from cafe staff, state a preparation preference and ask its price; no real purchase or staff dialogue required.",
        "variants": [
            {
                "id": "var_cafes_place_order_1",
                "prompt_en": "Imagine you are ordering at a cafe. Speak to the staff, order one drink, explain one preference for how it is prepared, and ask how much it costs.",
                "meaning_ko": "카페에서 주문하는 상황입니다. 직원에게 직접 말하듯 음료 하나를 주문하고, 만드는 방식에 대한 선호 한 가지를 말한 뒤 가격을 물어보세요.",
                "answer_task": "Cafe transaction: one drink order, one preparation preference and a price question."
            },
            {
                "id": "var_cafes_place_order_2",
                "prompt_en": "You are at a cafe counter. Tell the staff which drink you would like, give one detail about how you want it made, and ask for the price.",
                "meaning_ko": "카페 주문대에 있습니다. 직원에게 원하는 음료와 만드는 방식에 관한 세부 사항 한 가지를 말하고 가격을 물어보세요.",
                "answer_task": "The same drink order, preparation detail and price question, addressed to cafe staff."
            }
        ]
    },
]);
