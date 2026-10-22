"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.moviesPack = void 0;
const pack_1 = require("./pack");
exports.moviesPack = (0, pack_1.defineReviewedPack)('movies', [
    {
        id: 'fam_movies_memorable_viewing', title_ko: '기억에 남는 영화 감상 경험', task_type: 'experience',
        answer_intent: 'Recount one memorable occasion of watching a movie, including the situation and personal reaction; no required theater visit.',
        variants: [
            { id: 'var_movies_memorable_viewing_1', prompt_en: 'Tell me about a memorable time you watched a movie. What did you watch, and what made that experience stay with you?',
                meaning_ko: '영화를 봤던 경험 중 기억에 남는 한 번을 이야기해 주세요. 어떤 영화를 봤고, 왜 그 경험이 기억에 남았나요?', answer_task: 'One movie-viewing occasion, the movie and why the experience was memorable.' },
            { id: 'var_movies_memorable_viewing_2', prompt_en: 'Think of a movie-watching experience you still remember clearly. Describe the occasion and explain why it was memorable for you.',
                meaning_ko: '지금도 생생하게 기억나는 영화 감상 경험을 떠올려 보세요. 당시 상황과 그 경험이 기억에 남는 이유를 설명해 주세요.', answer_task: 'The same movie-viewing occasion and its personal significance.' },
        ],
    },
    {
        id: 'fam_movies_viewing_place_preference', title_ko: '영화 보기 좋아하는 장소와 이유', task_type: 'preference_reason',
        answer_intent: 'Choose watching movies at home or at a theater and explain reasons for that preference; no particular past event required.',
        variants: [
            { id: 'var_movies_viewing_place_preference_1', prompt_en: 'Would you rather watch a movie at home or at a theater? Explain your preference and what you enjoy about that setting.',
                meaning_ko: '집과 영화관 중 어디에서 영화를 보는 것을 더 좋아하나요? 선호하는 이유와 그 장소에서 즐기는 점을 설명해 주세요.', answer_task: 'Home versus theater preference and reasons.' },
            { id: 'var_movies_viewing_place_preference_2', prompt_en: 'When you can choose between watching a movie at home and going to a theater, which do you prefer? Tell me why it suits you.',
                meaning_ko: '집에서 보기와 영화관 가기 중 선택할 수 있다면 어느 쪽을 더 좋아하나요? 그 방식이 자신에게 잘 맞는 이유를 말씀해 주세요.', answer_task: 'The same home-or-theater choice, supported by personal reasons.' },
        ],
    },
    {
        "id": "fam_movies_sold_out_alternatives",
        "title_ko": "매진된 영화 대신 볼 방법 제안하기",
        "task_type": "roleplay",
        "answer_intent": "Tell a friend the planned movie showing is sold out, propose two alternatives and ask which works; no past experience is required.",
        "variants": [
            {
                "id": "var_movies_sold_out_alternatives_1",
                "prompt_en": "You planned to see a movie with a friend, but that showing is sold out. Speak to your friend, explain the problem, suggest two alternatives, and ask which option works for them.",
                "meaning_ko": "친구와 영화를 보기로 했지만 해당 상영 회차가 매진됐습니다. 친구에게 직접 문제를 설명하고 대안 두 가지를 제안한 뒤 어느 쪽이 괜찮은지 물어보세요.",
                "answer_task": "Sold-out movie roleplay: explain the problem, give two options and ask the friend to choose."
            },
            {
                "id": "var_movies_sold_out_alternatives_2",
                "prompt_en": "Imagine telling your friend that there are no tickets left for the movie showing you planned to attend together. Offer two other plans and ask which they would prefer.",
                "meaning_ko": "친구와 함께 보려던 영화 상영 회차에 남은 표가 없다고 알리는 상황입니다. 다른 계획 두 가지를 제안하고 친구가 어느 쪽을 선호하는지 물어보세요.",
                "answer_task": "The same sold-out showing and two alternative plans, addressed directly to the friend."
            }
        ]
    },
    {
        "id": "fam_movies_two_settings_comparison",
        "title_ko": "집과 영화관의 감상 환경 비교",
        "task_type": "comparison",
        "answer_intent": "Compare watching movies at home and at a theater through viewing conditions and experience; choosing a preferred setting is not the task.",
        "variants": [
            {
                "id": "var_movies_two_settings_comparison_1",
                "prompt_en": "Compare watching a movie at home with watching one at a theater. How do the viewing conditions and the overall experience differ?",
                "meaning_ko": "집에서 영화를 보는 것과 영화관에서 보는 것을 비교해 주세요. 감상 환경과 전체적인 경험은 어떻게 다른가요?",
                "answer_task": "Home and theater movie viewing compared through conditions and overall experience."
            },
            {
                "id": "var_movies_two_settings_comparison_2",
                "prompt_en": "What differences are there between seeing a movie at home and going to a theater? Explain how the setting changes the way people experience a movie.",
                "meaning_ko": "집에서 영화 보기와 영화관에 가기에는 어떤 차이가 있나요? 장소가 영화 감상 경험을 어떻게 바꾸는지 설명해 주세요.",
                "answer_task": "The same two movie settings and the differences they make to viewing."
            }
        ]
    },
]);
