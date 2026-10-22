"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.publicServicesPack = void 0;
const pack_1 = require("./pack");
// Original app-authored practice content; not official or reconstructed exam questions.
exports.publicServicesPack = (0, pack_1.defineReviewedPack)('public_services', [
    {
        "id": "fam_public_services_library_use_routine",
        "title_ko": "도서관에서 책을 빌리는 순서",
        "task_type": "routine",
        "answer_intent": "Explain a usual library visit for finding, borrowing and returning books.",
        "variants": [
            {
                "id": "var_public_services_library_use_routine_1",
                "prompt_en": "Describe how you usually use a library to borrow books. How do you find a book, check it out and return it?",
                "meaning_ko": "도서관에서 보통 어떻게 책을 빌리나요? 책을 찾고 대출하고 반납하는 순서를 설명해 주세요.",
                "answer_task": "Explain a usual library visit for finding, borrowing and returning books."
            },
            {
                "id": "var_public_services_library_use_routine_2",
                "prompt_en": "Walk me through your normal library borrowing routine, including choosing a book, borrowing it and bringing it back.",
                "meaning_ko": "책을 고르고 빌린 뒤 돌려주는 과정을 포함해 평소 도서관 이용 순서를 말해 주세요.",
                "answer_task": "Explain a usual library visit for finding, borrowing and returning books."
            }
        ]
    },
    {
        "id": "fam_public_services_postal_delivery_problem",
        "title_ko": "우편이나 택배 배송 문제 해결",
        "task_type": "problem_solution",
        "answer_intent": "Recount a delayed or misdirected parcel, the response and the outcome; no purchase or damaged item is required.",
        "variants": [
            {
                "id": "var_public_services_postal_delivery_problem_1",
                "prompt_en": "Tell me about a parcel that arrived late or went to the wrong place. What happened, what did you do, and how was the situation resolved?",
                "meaning_ko": "늦게 도착했거나 잘못된 장소로 간 소포에 대해 말해 주세요. 무슨 일이 있었고 어떻게 대응했으며 어떻게 마무리되었나요?",
                "answer_task": "Recount a delayed or misdirected parcel, the response and the outcome; no purchase or damaged item is required."
            },
            {
                "id": "var_public_services_postal_delivery_problem_2",
                "prompt_en": "Describe a delivery delay or address mix-up you experienced with a parcel. Explain your response and the final result.",
                "meaning_ko": "소포의 배송 지연이나 주소 착오를 겪었던 일을 설명해 주세요. 자신의 대응과 최종 결과를 이야기해 주세요.",
                "answer_task": "Recount a delayed or misdirected parcel, the response and the outcome; no purchase or damaged item is required."
            }
        ]
    },
    {
        "id": "fam_public_services_banking_channels_comparison",
        "title_ko": "창구와 온라인 서비스 비교",
        "task_type": "comparison",
        "answer_intent": "Compare using a bank branch and online banking for access and tasks, without financial recommendations.",
        "variants": [
            {
                "id": "var_public_services_banking_channels_comparison_1",
                "prompt_en": "Compare using a bank branch with using online banking. How do access and the tasks people can do differ?",
                "meaning_ko": "은행 창구 이용과 온라인 뱅킹을 비교해 주세요. 접근 방식과 처리할 수 있는 업무에 어떤 차이가 있나요?",
                "answer_task": "Compare using a bank branch and online banking for access and tasks, without financial recommendations."
            },
            {
                "id": "var_public_services_banking_channels_comparison_2",
                "prompt_en": "How does visiting a bank differ from using its online service? Discuss convenience of access and the kinds of tasks handled.",
                "meaning_ko": "은행을 직접 방문하는 것과 온라인 서비스를 이용하는 것은 어떻게 다른가요? 접근 편의와 처리하는 업무를 설명해 주세요.",
                "answer_task": "Compare using a bank branch and online banking for access and tasks, without financial recommendations."
            }
        ]
    },
    {
        "id": "fam_public_services_library_lost_book_request",
        "title_ko": "빌린 책을 잃어버린 상황 설명",
        "task_type": "roleplay",
        "answer_intent": "Tell a librarian a borrowed book was lost, explain the situation and ask what to do next.",
        "variants": [
            {
                "id": "var_public_services_library_lost_book_request_1",
                "prompt_en": "Imagine you cannot find a book you borrowed from the library. Explain the situation to a librarian and ask what you should do next.",
                "meaning_ko": "도서관에서 빌린 책을 찾을 수 없는 상황입니다. 사서에게 상황을 설명하고 다음에 무엇을 해야 하는지 물어봐 주세요.",
                "answer_task": "Tell a librarian a borrowed book was lost, explain the situation and ask what to do next."
            },
            {
                "id": "var_public_services_library_lost_book_request_2",
                "prompt_en": "You have lost a library book that is still checked out to you. Speak to the librarian, describe the problem and ask about the next steps.",
                "meaning_ko": "아직 반납하지 않은 도서관 책을 잃어버렸습니다. 사서에게 문제를 설명하고 후속 절차를 물어봐 주세요.",
                "answer_task": "Tell a librarian a borrowed book was lost, explain the situation and ask what to do next."
            }
        ]
    }
]);
