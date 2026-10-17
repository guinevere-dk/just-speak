"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.neighborhoodPack = void 0;
const pack_1 = require("./pack");
exports.neighborhoodPack = (0, pack_1.defineReviewedPack)('neighborhood', [
    {
        id: 'fam_neighborhood_current_area', title_ko: '지금 사는 동네의 모습', task_type: 'description',
        answer_intent: 'Describe the current neighborhood through its streets, nearby places and atmosphere; no past comparison.',
        variants: [
            { id: 'var_neighborhood_current_area_1', prompt_en: 'Describe the neighborhood where you live. What places are nearby, and what is the area like?',
                meaning_ko: '지금 사는 동네를 묘사해 주세요. 주변에는 어떤 곳들이 있고, 동네 분위기는 어떤가요?', answer_task: 'Current neighborhood: nearby places and atmosphere.' },
            { id: 'var_neighborhood_current_area_2', prompt_en: 'Help me picture your neighborhood. Tell me about the streets, nearby places, and the general atmosphere.',
                meaning_ko: '동네의 모습을 떠올릴 수 있게 설명해 주세요. 거리와 주변 장소, 전반적인 분위기는 어떤가요?', answer_task: 'Picture the current neighborhood using its streets, places and atmosphere.' },
        ],
    },
    {
        id: 'fam_neighborhood_noticed_change', title_ko: '동네에서 눈에 띈 변화', task_type: 'change_over_time',
        answer_intent: 'Explain one change noticed in the neighborhood, contrasting that same feature before and after and its everyday effect.',
        variants: [
            { id: 'var_neighborhood_noticed_change_1', prompt_en: 'Tell me about one change you have noticed in your neighborhood. What was it like before, and how has the change affected daily life?',
                meaning_ko: '동네에서 눈에 띈 변화 한 가지를 이야기해 주세요. 예전에는 어땠고, 그 변화가 일상에 어떤 영향을 주었나요?', answer_task: 'One neighborhood change: before, after and everyday effect.' },
            { id: 'var_neighborhood_noticed_change_2', prompt_en: 'Think of something in your neighborhood that is different now. Describe how it used to be and what the change means for everyday life.',
                meaning_ko: '동네에서 지금은 달라진 것 한 가지를 떠올려 보세요. 예전 모습과 그 변화가 일상에 미친 영향을 설명해 주세요.', answer_task: 'The same changed neighborhood feature, its earlier state and daily impact.' },
        ],
    },
]);
