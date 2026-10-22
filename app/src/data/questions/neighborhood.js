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
    {
        "id": "fam_neighborhood_lost_bag_help",
        "title_ko": "분실한 가방을 찾도록 도움 요청하기",
        "task_type": "roleplay",
        "answer_intent": "Tell a community-center receptionist about a lost bag, describe it and the last-seen location, and ask for help; the bag need not be found.",
        "variants": [
            {
                "id": "var_neighborhood_lost_bag_help_1",
                "prompt_en": "You think you left your bag at a community center. Speak to the receptionist, describe the bag and where you last saw it, and ask for help finding it.",
                "meaning_ko": "주민센터에 가방을 두고 온 것 같습니다. 안내 직원에게 직접 가방의 모습과 마지막으로 본 장소를 설명하고 찾는 데 도움을 요청해 주세요.",
                "answer_task": "Lost-bag roleplay: describe the bag, last-seen place and a direct request for help."
            },
            {
                "id": "var_neighborhood_lost_bag_help_2",
                "prompt_en": "Imagine asking the front desk at a community center about a bag you may have left there. Explain what it looks like, say where you last had it, and ask what they can do to help.",
                "meaning_ko": "주민센터 안내 데스크에 두고 왔을 수 있는 가방을 문의하는 상황입니다. 가방의 생김새와 마지막으로 가지고 있던 장소를 말하고 도움을 요청해 주세요.",
                "answer_task": "The same possible bag loss at a community center and request to the front desk."
            }
        ]
    },
    {
        "id": "fam_neighborhood_budget_priority",
        "title_ko": "동네 예산의 우선순위에 대한 의견",
        "task_type": "opinion",
        "answer_intent": "Under a limited community budget, prioritize park benches or community events, justify the choice and discuss one possible drawback; a hypothetical policy opinion, not a personal preference alone.",
        "variants": [
            {
                "id": "var_neighborhood_budget_priority_1",
                "prompt_en": "If your neighborhood had a limited budget for either more park benches or more community events, which should come first? Explain your reasons and discuss one possible drawback of your choice.",
                "meaning_ko": "동네의 한정된 예산으로 공원 벤치를 늘리거나 주민 행사를 늘릴 수 있다면 무엇을 우선해야 할까요? 이유를 설명하고 선택의 단점 한 가지도 이야기해 주세요.",
                "answer_task": "Hypothetical community-budget opinion: choose between benches and events, give reasons and a drawback."
            },
            {
                "id": "var_neighborhood_budget_priority_2",
                "prompt_en": "Imagine your community can afford only one improvement: extra benches in its parks or additional local events. Which would you recommend prioritizing, why, and what disadvantage might that decision have?",
                "meaning_ko": "동네에서 공원 벤치를 추가하거나 지역 행사를 늘리는 것 중 하나만 할 예산이 있다고 가정해 보세요. 무엇을 우선하라고 권하고, 이유와 예상되는 단점은 무엇인가요?",
                "answer_task": "The same limited-budget choice, supported recommendation and possible disadvantage."
            }
        ]
    },
    {
        "id": "fam_neighborhood_visitor_directions",
        "title_ko": "방문객에게 길 안내하기",
        "task_type": "roleplay",
        "answer_intent": "Give a visitor direct directions from a park entrance to a nearby community center along a learner-chosen hypothetical route, with two landmarks and an arrival cue.",
        "variants": [
            {
                "id": "var_neighborhood_visitor_directions_1",
                "prompt_en": "Imagine meeting a visitor at a park entrance. Give directions to a nearby community center. For this roleplay, choose a simple route, describe two landmarks along the way, and explain how to recognize the destination.",
                "meaning_ko": "공원 입구에서 방문객을 만났다고 가정해 보세요. 가까운 주민센터까지 길을 안내해 주세요. 이 상황극에서는 간단한 경로를 정하고, 길을 찾는 데 도움이 될 눈에 띄는 장소 두 곳과 목적지에 도착했음을 알 수 있는 특징을 설명해 주세요.",
                "answer_task": "Directions roleplay: park entrance to community center, a hypothetical route, two landmarks and an arrival cue."
            },
            {
                "id": "var_neighborhood_visitor_directions_2",
                "prompt_en": "A visitor at the entrance to a park asks how to get to a community center nearby. Choose a simple route for this imagined situation and explain it directly to the visitor, including two landmarks and how to tell they have arrived.",
                "meaning_ko": "공원 입구의 방문객이 근처 주민센터로 가는 길을 묻습니다. 가상의 상황에 맞게 간단한 경로를 정하고, 눈에 띄는 장소 두 곳과 도착 여부를 알아볼 특징을 포함해 방문객에게 직접 설명해 주세요.",
                "answer_task": "The same imagined park-to-community-center route with two landmarks and a destination cue."
            }
        ]
    },
]);
