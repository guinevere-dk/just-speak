"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.musicPack = void 0;
// Existing IDs, prompts, parentage and source provenance are retained from P4-02.
exports.musicPack = {
    "families": [
        {
            "id": "fam_music_routine",
            "answer_intent": "Describe habitual music listening and preferred genres or artists.",
            "selection_status": "active",
            "title_ko": "음악 감상 습관과 좋아하는 장르",
            "topic": "music",
            "task_type": "description",
            "version": 1
        }
    ],
    "variants": [
        {
            "id": "var_music_1",
            "answer_task": "Preferred music and usual listening time/place.",
            "selection_status": "active",
            "family_id": "fam_music_routine",
            "prompt_en": "What kind of music do you like listening to? When and where do you usually listen to music?",
            "meaning_ko": "어떤 종류의 음악을 즐겨 듣나요? 주로 언제 어디서 음악을 듣나요?",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "pilot_reviewed",
            "production_eligible": 1
        },
        {
            "id": "var_music_2",
            "answer_task": "Listening routine with preferred artists or genres.",
            "selection_status": "active",
            "family_id": "fam_music_routine",
            "prompt_en": "Tell me about your music listening routine. Do you have any favorite artists or specific genres?",
            "meaning_ko": "음악 감상 일과에 대해 이야기해 주세요. 특별히 좋아하는 아티스트나 장르가 있나요?",
            "variant_version": 1,
            "source_type": "original_development_fixture",
            "review_status": "pilot_reviewed",
            "production_eligible": 1
        }
    ]
};
