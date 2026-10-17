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
]);
