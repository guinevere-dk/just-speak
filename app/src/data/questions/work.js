"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.workPack = void 0;
const pack_1 = require("./pack");
// Original app-authored practice content; not official or reconstructed exam questions.
exports.workPack = (0, pack_1.defineReviewedPack)('work', [
    {
        "id": "fam_work_workspace_description",
        "title_ko": "일하는 공간",
        "task_type": "description",
        "answer_intent": "Describe a familiar workspace, its layout and activities; current employment is not required.",
        "variants": [
            {
                "id": "var_work_workspace_description_1",
                "prompt_en": "Describe a place where people work that you know well. What is the space like, and what do people do there? It can be a past or unpaid workplace.",
                "meaning_ko": "잘 아는 일하는 공간을 설명해 주세요. 공간은 어떻게 생겼고, 사람들은 무엇을 하나요? 과거 직장이나 봉사활동 장소여도 괜찮아요.",
                "answer_task": "Describe a familiar workspace, its layout and activities; current employment is not required."
            },
            {
                "id": "var_work_workspace_description_2",
                "prompt_en": "Tell me about a workspace you are familiar with, including a former job or volunteer setting. Describe its layout and the work done there.",
                "meaning_ko": "이전 직장이나 봉사활동 장소 등 익숙한 업무 공간을 말해 주세요. 공간의 배치와 그곳에서 하는 일을 설명해 주세요.",
                "answer_task": "Describe a familiar workspace, its layout and activities; current employment is not required."
            }
        ]
    },
    {
        "id": "fam_work_workday_routine",
        "title_ko": "하루 업무의 흐름",
        "task_type": "routine",
        "answer_intent": "Explain a typical workday in a current, past or unpaid role in chronological order.",
        "variants": [
            {
                "id": "var_work_workday_routine_1",
                "prompt_en": "Walk me through a typical day in a job or volunteer role you know. What happens at the start, during the day and at the end?",
                "meaning_ko": "알고 있는 직장이나 봉사활동의 보통 하루를 설명해 주세요. 시작할 때, 일하는 동안, 마칠 때 무엇을 하나요?",
                "answer_task": "Explain a typical workday in a current, past or unpaid role in chronological order."
            },
            {
                "id": "var_work_workday_routine_2",
                "prompt_en": "Describe the usual sequence of a workday in a current, former or unpaid role. How does the day begin, continue and finish?",
                "meaning_ko": "현재나 과거의 일, 또는 보수 없이 하는 활동에서 하루가 어떻게 진행되는지 설명해 주세요. 시작부터 마무리까지 말해 주세요.",
                "answer_task": "Explain a typical workday in a current, past or unpaid role in chronological order."
            }
        ]
    },
    {
        "id": "fam_work_work_task_problem",
        "title_ko": "업무 중 어려움을 해결한 경험",
        "task_type": "problem_solution",
        "answer_intent": "Recount an obstacle while completing a work task, the response and the outcome.",
        "variants": [
            {
                "id": "var_work_work_task_problem_1",
                "prompt_en": "Tell me about a difficulty you faced while completing a work or volunteer task. What was the problem, how did you respond, and what happened?",
                "meaning_ko": "업무나 봉사활동의 과제를 마치다가 어려움을 겪었던 일을 말해 주세요. 문제와 대응, 결과는 무엇이었나요?",
                "answer_task": "Recount an obstacle while completing a work task, the response and the outcome."
            },
            {
                "id": "var_work_work_task_problem_2",
                "prompt_en": "Describe a problem that made a job-related or volunteer task difficult. Explain what you did to deal with it and the result.",
                "meaning_ko": "업무나 봉사활동을 어렵게 만든 문제를 설명해 주세요. 해결하기 위해 무엇을 했고 결과는 어땠나요?",
                "answer_task": "Recount an obstacle while completing a work task, the response and the outcome."
            }
        ]
    },
    {
        "id": "fam_work_deadline_negotiation",
        "title_ko": "동료와 마감 일정 조율하기",
        "task_type": "roleplay",
        "answer_intent": "Tell a teammate more time is needed, explain why and propose two ways to adjust the work plan.",
        "variants": [
            {
                "id": "var_work_deadline_negotiation_1",
                "prompt_en": "Imagine you need more time for a shared work task. Speak to your teammate, explain why, and propose two ways to adjust the work plan.",
                "meaning_ko": "공동 업무에 시간이 더 필요한 상황입니다. 동료에게 이유를 설명하고 업무 계획을 조정할 방법 두 가지를 제안해 주세요.",
                "answer_task": "Tell a teammate more time is needed, explain why and propose two ways to adjust the work plan."
            },
            {
                "id": "var_work_deadline_negotiation_2",
                "prompt_en": "You cannot finish your part of a shared task on the planned date. Tell your teammate why and suggest two possible adjustments to the plan.",
                "meaning_ko": "공동 과제에서 맡은 일을 예정된 날까지 끝내기 어렵습니다. 동료에게 이유를 말하고 계획을 조정할 대안 두 가지를 제시해 주세요.",
                "answer_task": "Tell a teammate more time is needed, explain why and propose two ways to adjust the work plan."
            }
        ]
    }
]);
