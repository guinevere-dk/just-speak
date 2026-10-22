"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.healthPack = void 0;
const pack_1 = require("./pack");
// Original app-authored practice content; not official or reconstructed exam questions.
exports.healthPack = (0, pack_1.defineReviewedPack)('health', [
    {
        "id": "fam_health_clinic_description",
        "title_ko": "병원의 이용 공간 묘사",
        "task_type": "description",
        "answer_intent": "Describe a familiar clinic reception, waiting area and organization of a visit without medical advice.",
        "variants": [
            {
                "id": "var_health_clinic_description_1",
                "prompt_en": "Describe a clinic you are familiar with. What are its reception and waiting areas like, and how do visitors move through them?",
                "meaning_ko": "알고 있는 병원을 설명해 주세요. 접수 공간과 대기실은 어떻고, 방문자는 어떤 순서로 공간을 이용하나요?",
                "answer_task": "Describe a familiar clinic reception, waiting area and organization of a visit without medical advice."
            },
            {
                "id": "var_health_clinic_description_2",
                "prompt_en": "Tell me about the layout of a clinic you know, especially the reception desk, waiting room and the usual visitor flow.",
                "meaning_ko": "잘 아는 병원의 배치를 말해 주세요. 특히 접수대와 대기실, 보통의 이용 동선을 설명해 주세요.",
                "answer_task": "Describe a familiar clinic reception, waiting area and organization of a visit without medical advice."
            }
        ]
    },
    {
        "id": "fam_health_rest_routine",
        "title_ko": "쉬는 시간과 잠자리 습관",
        "task_type": "routine",
        "answer_intent": "Describe a personal everyday routine for winding down and preparing to sleep, without prescribing health advice.",
        "variants": [
            {
                "id": "var_health_rest_routine_1",
                "prompt_en": "Describe your usual routine for winding down before sleep. What do you do, in what order, and what makes the time comfortable for you?",
                "meaning_ko": "잠들기 전 긴장을 푸는 평소 습관을 설명해 주세요. 어떤 순서로 무엇을 하고, 어떤 점이 자신을 편하게 하나요?",
                "answer_task": "Describe a personal everyday routine for winding down and preparing to sleep, without prescribing health advice."
            },
            {
                "id": "var_health_rest_routine_2",
                "prompt_en": "What is your typical evening rest routine before going to bed? Walk me through the steps and explain what you find relaxing.",
                "meaning_ko": "잠자리에 들기 전 저녁 휴식 습관은 어떤가요? 순서대로 설명하고 자신이 편안하게 느끼는 점을 말해 주세요.",
                "answer_task": "Describe a personal everyday routine for winding down and preparing to sleep, without prescribing health advice."
            }
        ]
    },
    {
        "id": "fam_health_healthcare_access_change",
        "title_ko": "병원 방문 준비 방식의 변화",
        "task_type": "change_over_time",
        "answer_intent": "Compare arranging clinic visits earlier and now and explain the everyday effect, without treatment recommendations.",
        "variants": [
            {
                "id": "var_health_healthcare_access_change_1",
                "prompt_en": "How has arranging a clinic visit changed from the past to today? Compare making arrangements then and now and explain the effect on daily life.",
                "meaning_ko": "과거와 지금 병원 방문을 준비하는 방식은 어떻게 달라졌나요? 준비 방법을 비교하고 일상에 미친 영향을 설명해 주세요.",
                "answer_task": "Compare arranging clinic visits earlier and now and explain the everyday effect, without treatment recommendations."
            },
            {
                "id": "var_health_healthcare_access_change_2",
                "prompt_en": "Compare how people you know used to organize clinic visits with how they do it now. What difference has the change made?",
                "meaning_ko": "자신이 아는 사람들이 예전에 병원 방문을 준비하던 방식과 지금의 방식을 비교해 주세요. 변화로 어떤 차이가 생겼나요?",
                "answer_task": "Compare arranging clinic visits earlier and now and explain the everyday effect, without treatment recommendations."
            }
        ]
    },
    {
        "id": "fam_health_appointment_inquiry",
        "title_ko": "첫 병원 방문에 관해 질문하기",
        "task_type": "roleplay",
        "answer_intent": "Ask a clinic receptionist three questions about first-visit arrangements, timing or preparation.",
        "variants": [
            {
                "id": "var_health_appointment_inquiry_1",
                "prompt_en": "Imagine you plan to visit a clinic for the first time. Ask the receptionist three questions about arranging and preparing for the visit.",
                "meaning_ko": "병원에 처음 방문할 계획입니다. 접수 직원에게 방문 일정과 준비에 관한 질문 세 가지를 해 주세요.",
                "answer_task": "Ask a clinic receptionist three questions about first-visit arrangements, timing or preparation."
            },
            {
                "id": "var_health_appointment_inquiry_2",
                "prompt_en": "You are calling a clinic before your first visit. Ask its receptionist three questions to find out when and how to visit and what to prepare.",
                "meaning_ko": "첫 방문을 앞두고 병원에 전화한 상황입니다. 언제 어떻게 방문하고 무엇을 준비할지 알아보는 질문 세 가지를 해 주세요.",
                "answer_task": "Ask a clinic receptionist three questions about first-visit arrangements, timing or preparation."
            }
        ]
    }
]);
