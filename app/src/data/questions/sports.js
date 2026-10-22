"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sportsPack = void 0;
const pack_1 = require("./pack");
// Original app-authored practice content; not official or reconstructed exam questions.
exports.sportsPack = (0, pack_1.defineReviewedPack)('sports', [
    {
        "id": "fam_sports_watched_sport_description",
        "title_ko": "관람하는 스포츠 소개",
        "task_type": "description",
        "answer_intent": "Describe a familiar spectator sport, its main action and what a viewer follows; expert rules are not required.",
        "variants": [
            {
                "id": "var_sports_watched_sport_description_1",
                "prompt_en": "Describe a sport you know as a viewer. What are players trying to do, and what does a spectator mainly watch?",
                "meaning_ko": "관람자로서 알고 있는 스포츠를 설명해 주세요. 선수들은 무엇을 하려 하고, 관중은 주로 무엇을 보나요?",
                "answer_task": "Describe a familiar spectator sport, its main action and what a viewer follows; expert rules are not required."
            },
            {
                "id": "var_sports_watched_sport_description_2",
                "prompt_en": "Tell me about a sport you have watched. Explain its main action and what helps a viewer follow the game.",
                "meaning_ko": "본 적 있는 스포츠 하나를 말해 주세요. 주요 경기 동작과 관중이 경기를 이해할 때 보는 점을 설명해 주세요.",
                "answer_task": "Describe a familiar spectator sport, its main action and what a viewer follows; expert rules are not required."
            }
        ]
    },
    {
        "id": "fam_sports_memorable_match_experience",
        "title_ko": "기억에 남는 경기 관람",
        "task_type": "experience",
        "answer_intent": "Recount one sports match watched in person or on a screen, a memorable moment and reaction.",
        "variants": [
            {
                "id": "var_sports_memorable_match_experience_1",
                "prompt_en": "Tell me about a memorable sports match you watched, in person or on a screen. What happened, and how did you react?",
                "meaning_ko": "직접 또는 화면으로 본 기억에 남는 경기를 말해 주세요. 무슨 일이 있었고 어떻게 반응했나요?",
                "answer_task": "Recount one sports match watched in person or on a screen, a memorable moment and reaction."
            },
            {
                "id": "var_sports_memorable_match_experience_2",
                "prompt_en": "Describe one sports game you still remember watching. Explain where you watched it, a key moment and your feelings.",
                "meaning_ko": "관람했던 경기 중 지금도 기억나는 하나를 설명해 주세요. 어디서 봤고, 어떤 장면이 있었으며, 어떤 기분이었나요?",
                "answer_task": "Recount one sports match watched in person or on a screen, a memorable moment and reaction."
            }
        ]
    },
    {
        "id": "fam_sports_viewing_options_comparison",
        "title_ko": "현장과 중계 관람 비교",
        "task_type": "comparison",
        "answer_intent": "Compare watching a sport at the venue and through a broadcast in experience and access.",
        "variants": [
            {
                "id": "var_sports_viewing_options_comparison_1",
                "prompt_en": "Compare watching a sports game at the venue with watching a broadcast. How do the viewing experience and ease of access differ?",
                "meaning_ko": "스포츠 경기를 현장에서 보는 것과 중계로 보는 것을 비교해 주세요. 관람 경험과 접근 편의는 어떻게 다른가요?",
                "answer_task": "Compare watching a sport at the venue and through a broadcast in experience and access."
            },
            {
                "id": "var_sports_viewing_options_comparison_2",
                "prompt_en": "How does seeing a game in person differ from following it on a screen? Discuss what you experience and how you get access to each.",
                "meaning_ko": "경기를 직접 보는 것과 화면으로 보는 것은 어떻게 다른가요? 각각의 경험과 관람하기까지의 과정을 설명해 주세요.",
                "answer_task": "Compare watching a sport at the venue and through a broadcast in experience and access."
            }
        ]
    },
    {
        "id": "fam_sports_event_inquiry",
        "title_ko": "경기 관람 정보를 질문하기",
        "task_type": "roleplay",
        "answer_intent": "Ask sports event staff three questions about tickets, seating or arrival before attending.",
        "variants": [
            {
                "id": "var_sports_event_inquiry_1",
                "prompt_en": "Imagine you want to attend a sports event. Ask the event staff three questions about tickets, seating or arriving at the venue.",
                "meaning_ko": "스포츠 경기를 보러 가려는 상황입니다. 행사 담당자에게 입장권, 좌석, 도착에 관한 질문 세 가지를 해 주세요.",
                "answer_task": "Ask sports event staff three questions about tickets, seating or arrival before attending."
            },
            {
                "id": "var_sports_event_inquiry_2",
                "prompt_en": "You are planning to watch a game at a stadium. Ask a staff member three questions to prepare for tickets, seats and getting into the venue.",
                "meaning_ko": "경기장에서 경기를 관람하려고 합니다. 입장권과 좌석, 입장 준비를 위해 직원에게 질문 세 가지를 해 주세요.",
                "answer_task": "Ask sports event staff three questions about tickets, seating or arrival before attending."
            }
        ]
    }
]);
