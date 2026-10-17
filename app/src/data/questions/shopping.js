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
]);
