"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.studyPack = void 0;
const pack_1 = require("./pack");
// Original app-authored practice content; not official or reconstructed exam questions.
exports.studyPack = (0, pack_1.defineReviewedPack)('study', [
    {
        "id": "fam_study_learning_routine",
        "title_ko": "공부하는 평소 순서",
        "task_type": "routine",
        "answer_intent": "Describe the usual steps used to learn a subject or skill.",
        "variants": [
            {
                "id": "var_study_learning_routine_1",
                "prompt_en": "Choose a subject or skill you are learning. Describe what you usually do before, during and after a study session.",
                "meaning_ko": "배우고 있는 과목이나 기술을 골라 주세요. 보통 공부 전과 도중, 마친 뒤에 무엇을 하나요?",
                "answer_task": "Describe the usual steps used to learn a subject or skill."
            },
            {
                "id": "var_study_learning_routine_2",
                "prompt_en": "Tell me your usual routine for studying something. How do you prepare, practice and review it?",
                "meaning_ko": "무언가를 공부하는 평소 순서를 말해 주세요. 어떻게 준비하고, 연습하고, 복습하나요?",
                "answer_task": "Describe the usual steps used to learn a subject or skill."
            }
        ]
    },
    {
        "id": "fam_study_learning_achievement",
        "title_ko": "배움에서 성취를 느낀 경험",
        "task_type": "experience",
        "answer_intent": "Recount progress in learning a subject or skill, the effort made and the result.",
        "variants": [
            {
                "id": "var_study_learning_achievement_1",
                "prompt_en": "Tell me about a time you made progress in learning something. What were you learning, what effort did you make, and what did you achieve?",
                "meaning_ko": "무언가를 배우며 발전했다고 느낀 경험을 말해 주세요. 무엇을 배웠고, 어떤 노력을 했으며, 무엇을 이루었나요?",
                "answer_task": "Recount progress in learning a subject or skill, the effort made and the result."
            },
            {
                "id": "var_study_learning_achievement_2",
                "prompt_en": "Describe a learning achievement you remember. Explain the skill or subject, how you worked on it and the result.",
                "meaning_ko": "기억에 남는 학습 성취를 설명해 주세요. 배운 내용과 노력한 과정, 결과를 이야기해 주세요.",
                "answer_task": "Recount progress in learning a subject or skill, the effort made and the result."
            }
        ]
    },
    {
        "id": "fam_study_study_methods_comparison",
        "title_ko": "혼자 공부와 함께 공부 비교",
        "task_type": "comparison",
        "answer_intent": "Compare studying alone and with others in concentration and feedback; choosing a favorite is not required.",
        "variants": [
            {
                "id": "var_study_study_methods_comparison_1",
                "prompt_en": "Compare studying alone with studying with other people. How do they differ in concentration and getting feedback?",
                "meaning_ko": "혼자 공부하는 것과 다른 사람들과 함께 공부하는 것을 비교해 주세요. 집중과 피드백 면에서 어떻게 다른가요?",
                "answer_task": "Compare studying alone and with others in concentration and feedback; choosing a favorite is not required."
            },
            {
                "id": "var_study_study_methods_comparison_2",
                "prompt_en": "What differences do you notice between individual and group study? Discuss focus and the feedback you can get in each setting.",
                "meaning_ko": "개인 학습과 그룹 학습에서 어떤 차이를 느끼나요? 각각의 집중도와 받을 수 있는 피드백을 설명해 주세요.",
                "answer_task": "Compare studying alone and with others in concentration and feedback; choosing a favorite is not required."
            }
        ]
    },
    {
        "id": "fam_study_course_inquiry",
        "title_ko": "새 강좌에 관해 질문하기",
        "task_type": "roleplay",
        "answer_intent": "Ask a course coordinator three questions about a language or creative class before enrolling.",
        "variants": [
            {
                "id": "var_study_course_inquiry_1",
                "prompt_en": "Imagine you are interested in a language or creative class. Ask the course coordinator three questions before deciding whether to enroll.",
                "meaning_ko": "언어나 창작 강좌에 관심이 있는 상황입니다. 등록을 결정하기 전에 담당자에게 질문 세 가지를 해 주세요.",
                "answer_task": "Ask a course coordinator three questions about a language or creative class before enrolling."
            },
            {
                "id": "var_study_course_inquiry_2",
                "prompt_en": "You are considering joining a language or arts course. Speak to the coordinator and ask three questions to learn whether the class suits you.",
                "meaning_ko": "언어 또는 예술 강좌를 들을지 고민 중입니다. 자신에게 맞는지 알아보도록 담당자에게 질문 세 가지를 해 주세요.",
                "answer_task": "Ask a course coordinator three questions about a language or creative class before enrolling."
            }
        ]
    }
]);
