"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shoppingPack = void 0;
const pack_1 = require("./pack");
exports.shoppingPack = (0, pack_1.defineReviewedPack)('shopping', [
    {
        id: 'fam_shopping_everyday_routine', title_ko: '생활용품을 사는 평소 과정', task_type: 'routine',
        answer_intent: 'Explain the usual process for buying everyday necessities, from deciding what is needed to choosing and buying items; online or in person.',
        variants: [
            { id: 'var_shopping_everyday_routine_1', prompt_en: 'How do you usually shop for everyday necessities? Walk me through how you decide what to buy and how you make your purchases.',
                meaning_ko: '생활에 필요한 물건은 보통 어떻게 사나요? 무엇을 살지 정하는 것부터 구매까지 평소 과정을 설명해 주세요.', answer_task: 'Usual necessities-shopping process, from planning to purchase.' },
            { id: 'var_shopping_everyday_routine_2', prompt_en: 'Describe your normal routine for buying things you need regularly. How do you prepare, choose the items, and buy them?',
                meaning_ko: '정기적으로 필요한 물건을 사는 평소 방식을 설명해 주세요. 어떻게 준비하고, 물건을 고르고, 구매하나요?', answer_task: 'The same routine for planning, choosing and buying necessities.' },
        ],
    },
    {
        id: 'fam_shopping_purchase_problem', title_ko: '구매한 물건의 문제와 대응', task_type: 'problem_solution',
        answer_intent: 'Recount one problem with a purchased item, what the learner did about it and the outcome; a successful refund is not required.',
        variants: [
            { id: 'var_shopping_purchase_problem_1', prompt_en: 'Tell me about a problem with something you bought. What was wrong, what did you do about it, and how did it turn out?',
                meaning_ko: '구매한 물건에 문제가 있었던 경험을 이야기해 주세요. 무엇이 문제였고, 어떻게 대응했으며, 결과는 어땠나요?', answer_task: 'One purchased-item problem, response and outcome.' },
            { id: 'var_shopping_purchase_problem_2', prompt_en: 'Describe a time when an item you purchased had a problem. Explain the issue, the steps you took, and what happened in the end.',
                meaning_ko: '구매한 물건에 문제가 있었던 때를 설명해 주세요. 문제의 내용과 대응 과정, 최종 결과를 말씀해 주세요.', answer_task: 'The same purchase problem from discovery through response to outcome.' },
        ],
    },
    {
        "id": "fam_shopping_damaged_item_request",
        "title_ko": "손상된 물건에 대한 처리 요청하기",
        "task_type": "roleplay",
        "answer_intent": "Address a seller about an item that arrived damaged and propose two possible remedies; no refund entitlement or successful outcome is assumed.",
        "variants": [
            {
                "id": "var_shopping_damaged_item_request_1",
                "prompt_en": "An item you ordered has arrived damaged. Speak to the seller, explain what is wrong, and suggest two possible ways they could help resolve the problem.",
                "meaning_ko": "주문한 물건이 손상된 채 도착했습니다. 판매자에게 직접 문제를 설명하고 도움받을 수 있는 처리 방법 두 가지를 제안해 주세요.",
                "answer_task": "Damaged-order roleplay: explain the damage and propose two remedies to the seller."
            },
            {
                "id": "var_shopping_damaged_item_request_2",
                "prompt_en": "Imagine contacting a seller because a product was damaged when it was delivered. Describe the issue and ask for help by proposing two possible solutions.",
                "meaning_ko": "배송된 제품이 손상되어 판매자에게 연락하는 상황입니다. 문제를 설명하고 가능한 해결 방법 두 가지를 제안하며 도움을 요청해 주세요.",
                "answer_task": "The same damaged delivery and two requested solutions, addressed directly to the seller."
            }
        ]
    },
    {
        "id": "fam_shopping_useful_item",
        "title_ko": "일상에 유용한 물건 묘사",
        "task_type": "description",
        "answer_intent": "Describe one useful everyday physical item through appearance, use and usefulness; neither buying history nor a device/app is required.",
        "variants": [
            {
                "id": "var_shopping_useful_item_1",
                "prompt_en": "Describe an everyday object you find useful. What does it look like, how do you use it, and what makes it helpful?",
                "meaning_ko": "일상에서 유용하게 쓰는 물건 하나를 묘사해 주세요. 어떤 모습이고, 어떻게 사용하며, 어떤 점이 도움이 되나요?",
                "answer_task": "One everyday physical object: appearance, use and usefulness."
            },
            {
                "id": "var_shopping_useful_item_2",
                "prompt_en": "Think of a useful item you use in daily life. Tell me about its appearance, the way you use it, and why it is useful to you.",
                "meaning_ko": "일상에서 쓰는 유용한 물건 하나를 떠올려 보세요. 물건의 모습과 사용 방식, 자신에게 유용한 이유를 이야기해 주세요.",
                "answer_task": "The same useful everyday object described through looks, use and practical value."
            }
        ]
    },
]);
