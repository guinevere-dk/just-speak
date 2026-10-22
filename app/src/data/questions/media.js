"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mediaPack = void 0;
const pack_1 = require("./pack");
// Original app-authored practice content; not official or reconstructed exam questions.
exports.mediaPack = (0, pack_1.defineReviewedPack)('media', [
    {
        "id": "fam_media_news_use_routine",
        "title_ko": "뉴스를 접하는 평소 방식",
        "task_type": "routine",
        "answer_intent": "Describe a usual news-use routine, including sources, timing and checking information.",
        "variants": [
            {
                "id": "var_media_news_use_routine_1",
                "prompt_en": "Describe how you usually keep up with the news. When and where do you check it, and how do you look into a story that interests you?",
                "meaning_ko": "보통 뉴스를 어떻게 접하나요? 언제 어디서 확인하고, 관심 있는 소식은 어떻게 더 알아보나요?",
                "answer_task": "Describe a usual news-use routine, including sources, timing and checking information."
            },
            {
                "id": "var_media_news_use_routine_2",
                "prompt_en": "Walk me through your regular news routine, including your sources, the timing and how you check something you want to understand better.",
                "meaning_ko": "정보를 얻는 곳과 시간, 더 이해하고 싶은 내용을 확인하는 방법을 포함해 평소 뉴스 이용 순서를 말해 주세요.",
                "answer_task": "Describe a usual news-use routine, including sources, timing and checking information."
            }
        ]
    },
    {
        "id": "fam_media_news_formats_comparison",
        "title_ko": "기사와 영상 뉴스 비교",
        "task_type": "comparison",
        "answer_intent": "Compare written and video news in the detail provided and the speed of getting information.",
        "variants": [
            {
                "id": "var_media_news_formats_comparison_1",
                "prompt_en": "Compare reading a news article with watching a news video. How do they differ in detail and the speed of getting information?",
                "meaning_ko": "뉴스 기사를 읽는 것과 뉴스 영상을 보는 것을 비교해 주세요. 내용의 깊이와 정보를 얻는 속도에서 어떻게 다른가요?",
                "answer_task": "Compare written and video news in the detail provided and the speed of getting information."
            },
            {
                "id": "var_media_news_formats_comparison_2",
                "prompt_en": "What differences do you notice between text and video news? Discuss how much detail you get and how quickly you can find the information you need.",
                "meaning_ko": "글과 영상 뉴스에서 어떤 차이를 느끼나요? 얻을 수 있는 자세한 정보와 필요한 내용을 찾는 속도를 설명해 주세요.",
                "answer_task": "Compare written and video news in the detail provided and the speed of getting information."
            }
        ]
    },
    {
        "id": "fam_media_content_discovery_change",
        "title_ko": "새 프로그램을 찾는 방식의 변화",
        "task_type": "change_over_time",
        "answer_intent": "Compare how the learner found new shows earlier and now and the effect on what they try.",
        "variants": [
            {
                "id": "var_media_content_discovery_change_1",
                "prompt_en": "How has the way you discover new shows changed over time? Compare then and now and explain how it affects what you try watching.",
                "meaning_ko": "새 프로그램을 알게 되는 방식이 어떻게 달라졌나요? 이전과 지금을 비교하고, 새로 보는 콘텐츠에 어떤 영향을 주는지 설명해 주세요.",
                "answer_task": "Compare how the learner found new shows earlier and now and the effect on what they try."
            },
            {
                "id": "var_media_content_discovery_change_2",
                "prompt_en": "Compare how you used to find unfamiliar TV or online shows with how you find them today. What difference does that make to your viewing choices?",
                "meaning_ko": "낯선 TV나 온라인 프로그램을 예전과 지금 어떻게 찾는지 비교해 주세요. 시청 선택에는 어떤 차이가 생기나요?",
                "answer_task": "Compare how the learner found new shows earlier and now and the effect on what they try."
            }
        ]
    },
    {
        "id": "fam_media_streaming_access_request",
        "title_ko": "이용 중인 영상 서비스 접속 문의",
        "task_type": "roleplay",
        "answer_intent": "Explain to support that an existing streaming subscription cannot be accessed and request next steps; no real payment action.",
        "variants": [
            {
                "id": "var_media_streaming_access_request_1",
                "prompt_en": "Imagine you already subscribe to a video service, but you suddenly cannot access it. Explain the problem to customer support and ask what to do next.",
                "meaning_ko": "영상 서비스를 구독 중인데 갑자기 이용할 수 없는 상황입니다. 고객지원 담당자에게 문제를 설명하고 다음 조치를 물어봐 주세요.",
                "answer_task": "Explain to support that an existing streaming subscription cannot be accessed and request next steps; no real payment action."
            },
            {
                "id": "var_media_streaming_access_request_2",
                "prompt_en": "Your existing streaming service account has stopped giving you access. Speak to support, describe what happens and request help with the next steps.",
                "meaning_ko": "이용 중인 영상 서비스 계정으로 접속할 수 없게 되었습니다. 고객지원 담당자에게 증상을 설명하고 후속 조치에 대한 도움을 요청해 주세요.",
                "answer_task": "Explain to support that an existing streaming subscription cannot be accessed and request next steps; no real payment action."
            }
        ]
    }
]);
