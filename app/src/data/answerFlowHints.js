"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ANSWER_FLOW_HINTS = exports.HINT_REVIEWED_VARIANT_VERSIONS = void 0;
exports.getAnswerFlowHint = getAnswerFlowHint;
const questions_1 = require("./questions");
const reported_1 = require("./questions/reported");
const surveyQuestions_1 = require("./surveyQuestions");
// Explicit editorial sign-off for sharing or overriding each question's guide.
exports.HINT_REVIEWED_VARIANT_VERSIONS = {
    ...Object.fromEntries(reported_1.REPORTED_QUESTIONS.map(entry => [`var_${entry.key}_1`, 1])),
    "var_travel_desc_1": 1,
    "var_travel_desc_2": 1,
    "var_travel_unexpected_problem_1": 1,
    "var_travel_difficult_challenge_1": 1,
    "var_music_1": 1,
    "var_music_2": 1,
    "var_home_comp_1": 1,
    "var_home_comp_2": 1,
    "var_home_current_description_1": 1,
    "var_home_current_description_2": 1,
    "var_home_relaxing_routine_1": 1,
    "var_home_relaxing_routine_2": 1,
    "var_park_frequent_1": 1,
    "var_park_neighborhood_1": 1,
    "var_park_frequent_2": 1,
    "var_park_neighborhood_2": 1,
    "var_neighborhood_current_area_1": 1,
    "var_neighborhood_current_area_2": 1,
    "var_neighborhood_noticed_change_1": 1,
    "var_neighborhood_noticed_change_2": 1,
    "var_movies_memorable_viewing_1": 1,
    "var_movies_memorable_viewing_2": 1,
    "var_movies_viewing_place_preference_1": 1,
    "var_movies_viewing_place_preference_2": 1,
    "var_cafes_familiar_place_1": 1,
    "var_cafes_familiar_place_2": 1,
    "var_cafes_memorable_visit_1": 1,
    "var_cafes_memorable_visit_2": 1,
    "var_shopping_everyday_routine_1": 1,
    "var_shopping_everyday_routine_2": 1,
    "var_shopping_purchase_problem_1": 1,
    "var_shopping_purchase_problem_2": 1,
    "var_transportation_regular_journey_1": 1,
    "var_transportation_regular_journey_2": 1,
    "var_transportation_unexpected_delay_1": 1,
    "var_transportation_unexpected_delay_2": 1,
    "var_exercise_regular_activity_1": 1,
    "var_exercise_regular_activity_2": 1,
    "var_exercise_first_try_1": 1,
    "var_exercise_first_try_2": 1,
    "var_technology_useful_app_1": 1,
    "var_technology_useful_app_2": 1,
    "var_technology_device_problem_1": 1,
    "var_technology_device_problem_2": 1,
    "var_weather_preferred_season_1": 1,
    "var_weather_preferred_season_2": 1,
    "var_free_time_day_off_routine_1": 1,
    "var_free_time_day_off_routine_2": 1,
    "var_travel_hotel_inquiry_1": 1,
    "var_travel_hotel_inquiry_2": 1,
    "var_exercise_class_inquiry_1": 1,
    "var_exercise_class_inquiry_2": 1,
    "var_cafes_place_order_1": 1,
    "var_cafes_place_order_2": 1,
    "var_technology_app_inquiry_1": 1,
    "var_technology_app_inquiry_2": 1,
    "var_travel_booking_change_1": 1,
    "var_travel_booking_change_2": 1,
    "var_movies_sold_out_alternatives_1": 1,
    "var_movies_sold_out_alternatives_2": 1,
    "var_shopping_damaged_item_request_1": 1,
    "var_shopping_damaged_item_request_2": 1,
    "var_transportation_delay_message_1": 1,
    "var_transportation_delay_message_2": 1,
    "var_free_time_friend_invitation_1": 1,
    "var_free_time_friend_invitation_2": 1,
    "var_neighborhood_lost_bag_help_1": 1,
    "var_neighborhood_lost_bag_help_2": 1,
    "var_technology_privacy_tradeoff_1": 1,
    "var_technology_privacy_tradeoff_2": 1,
    "var_neighborhood_budget_priority_1": 1,
    "var_neighborhood_budget_priority_2": 1,
    "var_travel_responsible_visitors_1": 1,
    "var_travel_responsible_visitors_2": 1,
    "var_music_outdoor_events_opinion_1": 1,
    "var_music_outdoor_events_opinion_2": 1,
    "var_free_time_self_introduction_1": 1,
    "var_free_time_self_introduction_2": 1,
    "var_shopping_useful_item_1": 1,
    "var_shopping_useful_item_2": 1,
    "var_neighborhood_visitor_directions_1": 1,
    "var_neighborhood_visitor_directions_2": 1,
    "var_travel_first_trip_memory_1": 1,
    "var_travel_first_trip_memory_2": 1,
    "var_music_live_performance_1": 1,
    "var_music_live_performance_2": 1,
    "var_home_shared_time_memory_1": 1,
    "var_home_shared_time_memory_2": 1,
    "var_transportation_two_methods_1": 1,
    "var_transportation_two_methods_2": 1,
    "var_movies_two_settings_comparison_1": 1,
    "var_movies_two_settings_comparison_2": 1,
    "var_technology_communication_change_1": 1,
    "var_technology_communication_change_2": 1,
    "var_free_time_leisure_change_1": 1,
    "var_free_time_leisure_change_2": 1,
    "var_travel_planning_preference_1": 1,
    "var_travel_planning_preference_2": 1,
    "var_weather_outdoor_plan_problem_1": 1,
    "var_weather_outdoor_plan_problem_2": 1,
    'var_people_close_person_description_1': 1,
    'var_people_close_person_description_2': 1,
    'var_people_helpful_advice_experience_1': 1,
    'var_people_helpful_advice_experience_2': 1,
    'var_people_communication_preference_1': 1,
    'var_people_communication_preference_2': 1,
    'var_people_friendship_change_1': 1,
    'var_people_friendship_change_2': 1,
    'var_work_workspace_description_1': 1,
    'var_work_workspace_description_2': 1,
    'var_work_workday_routine_1': 1,
    'var_work_workday_routine_2': 1,
    'var_work_work_task_problem_1': 1,
    'var_work_work_task_problem_2': 1,
    'var_work_deadline_negotiation_1': 1,
    'var_work_deadline_negotiation_2': 1,
    'var_study_learning_routine_1': 1,
    'var_study_learning_routine_2': 1,
    'var_study_learning_achievement_1': 1,
    'var_study_learning_achievement_2': 1,
    'var_study_study_methods_comparison_1': 1,
    'var_study_study_methods_comparison_2': 1,
    'var_study_course_inquiry_1': 1,
    'var_study_course_inquiry_2': 1,
    'var_cooking_dish_preparation_process_1': 1,
    'var_cooking_dish_preparation_process_2': 1,
    'var_cooking_first_attempt_1': 1,
    'var_cooking_first_attempt_2': 1,
    'var_cooking_meal_sensory_description_1': 1,
    'var_cooking_meal_sensory_description_2': 1,
    'var_cooking_school_skills_opinion_1': 1,
    'var_cooking_school_skills_opinion_2': 1,
    'var_restaurants_restaurant_description_1': 1,
    'var_restaurants_restaurant_description_2': 1,
    'var_restaurants_memorable_meal_experience_1': 1,
    'var_restaurants_memorable_meal_experience_2': 1,
    'var_restaurants_wrong_order_request_1': 1,
    'var_restaurants_wrong_order_request_2': 1,
    'var_restaurants_dining_setting_preference_1': 1,
    'var_restaurants_dining_setting_preference_2': 1,
    'var_health_clinic_description_1': 1,
    'var_health_clinic_description_2': 1,
    'var_health_rest_routine_1': 1,
    'var_health_rest_routine_2': 1,
    'var_health_healthcare_access_change_1': 1,
    'var_health_healthcare_access_change_2': 1,
    'var_health_appointment_inquiry_1': 1,
    'var_health_appointment_inquiry_2': 1,
    'var_public_services_library_use_routine_1': 1,
    'var_public_services_library_use_routine_2': 1,
    'var_public_services_postal_delivery_problem_1': 1,
    'var_public_services_postal_delivery_problem_2': 1,
    'var_public_services_banking_channels_comparison_1': 1,
    'var_public_services_banking_channels_comparison_2': 1,
    'var_public_services_library_lost_book_request_1': 1,
    'var_public_services_library_lost_book_request_2': 1,
    'var_celebrations_annual_event_description_1': 1,
    'var_celebrations_annual_event_description_2': 1,
    'var_celebrations_festival_memory_1': 1,
    'var_celebrations_festival_memory_2': 1,
    'var_celebrations_celebrations_change_1': 1,
    'var_celebrations_celebrations_change_2': 1,
    'var_celebrations_inclusive_event_opinion_1': 1,
    'var_celebrations_inclusive_event_opinion_2': 1,
    'var_sports_watched_sport_description_1': 1,
    'var_sports_watched_sport_description_2': 1,
    'var_sports_memorable_match_experience_1': 1,
    'var_sports_memorable_match_experience_2': 1,
    'var_sports_viewing_options_comparison_1': 1,
    'var_sports_viewing_options_comparison_2': 1,
    'var_sports_event_inquiry_1': 1,
    'var_sports_event_inquiry_2': 1,
    'var_environment_recycling_routine_1': 1,
    'var_environment_recycling_routine_2': 1,
    'var_environment_shared_space_improvement_1': 1,
    'var_environment_shared_space_improvement_2': 1,
    'var_environment_habit_change_1': 1,
    'var_environment_habit_change_2': 1,
    'var_environment_reusable_packaging_opinion_1': 1,
    'var_environment_reusable_packaging_opinion_2': 1,
    'var_clothing_clothing_choice_routine_1': 1,
    'var_clothing_clothing_choice_routine_2': 1,
    'var_clothing_special_outfit_experience_1': 1,
    'var_clothing_special_outfit_experience_2': 1,
    'var_clothing_style_change_1': 1,
    'var_clothing_style_change_2': 1,
    'var_clothing_repair_or_replace_opinion_1': 1,
    'var_clothing_repair_or_replace_opinion_2': 1,
    'var_media_news_use_routine_1': 1,
    'var_media_news_use_routine_2': 1,
    'var_media_news_formats_comparison_1': 1,
    'var_media_news_formats_comparison_2': 1,
    'var_media_content_discovery_change_1': 1,
    'var_media_content_discovery_change_2': 1,
    'var_media_streaming_access_request_1': 1,
    'var_media_streaming_access_request_2': 1,
    'var_travel_future_trip_plan_1': 1,
    'var_travel_future_trip_plan_2': 1,
    'var_free_time_persuade_shared_activity_1': 1,
    'var_free_time_persuade_shared_activity_2': 1,
};
// Authored for each answer intent. These are optional thinking prompts, never
// sample answers or an official exam rubric. Do not fall back by topic/type.
exports.ANSWER_FLOW_HINTS = {
    ...Object.fromEntries(reported_1.REPORTED_QUESTIONS.map(entry => [`fam_${entry.key}`, { focus: entry.meaning, steps: entry.steps }])),
    fam_travel_desc: {
        focus: '가본 여행지 한 곳의 모습과 기억에 남는 점을 이야기해 보세요.',
        steps: [
            ['장소 떠올리기', '여행에서 가본 곳 중 어떤 장소가 떠오르나요?'],
            ['눈에 보이는 모습', '그곳의 풍경이나 모습에서 무엇이 눈에 띄었나요?'],
            ['기억에 남는 점', '어떤 특징 때문에 그 장소가 특별하게 느껴졌나요?'],
        ],
    },
    fam_travel_unexpected_problem: {
        focus: '여행 중 생긴 뜻밖의 문제와 해결 과정을 이야기해 보세요.',
        steps: [
            ['문제가 생긴 상황', '여행 중 어디에서 어떤 문제가 생겼나요?'],
            ['내가 한 대응', '상황을 해결하려고 무엇을 했나요?'],
            ['마무리', '어떤 과정을 거쳐 문제가 해결됐나요?'],
        ],
    },
    fam_travel_difficult_challenge: {
        focus: '여행 중 어려웠던 일 하나를 처음부터 마무리까지 이야기해 보세요.',
        steps: [
            ['어려웠던 일', '어떤 여행이었고, 무엇이 어렵게 느껴졌나요?'],
            ['그때의 과정', '그 일이 시작된 뒤 어떤 일이 이어졌나요?'],
            ['마무리', '그 일은 어떻게 끝났나요?'],
        ],
        reassurance: '문제를 멋지게 해결한 경험이 아니어도 괜찮아요.',
    },
    fam_music_routine: {
        focus: '즐겨 듣는 음악과 평소 음악을 듣는 방식을 이야기해 보세요.',
        steps: [
            ['즐겨 듣는 음악', '어떤 음악을 즐겨 듣나요?'],
            ['듣는 때와 장소', '평소 언제, 어디에서 음악을 듣나요?'],
            ['평소 듣는 방식', '그때 음악을 어떻게 즐기나요?'],
        ],
    },
    fam_home_change: {
        focus: '어릴 적 집과 지금 집을 같은 기준으로 비교해 보세요.',
        steps: [
            ['두 집 떠올리기', '어릴 적 살던 집과 지금 집은 각각 어떤 집인가요?'],
            ['차이가 큰 부분', '가장 눈에 띄는 차이 한 가지는 무엇인가요?'],
            ['같은 기준으로 비교', '그 부분이 예전 집에서는 어땠고, 지금 집에서는 어떤가요?'],
        ],
    },
    fam_home_current_description: {
        focus: '지금 사는 집의 공간과 전체적인 모습을 이야기해 보세요.',
        steps: [
            ['집 소개', '지금 어떤 집에서 살고 있나요?'],
            ['공간의 배치', '주요 방이나 공간은 어떻게 배치되어 있나요?'],
            ['구체적인 모습', '기억나는 공간의 모습이나 집의 분위기는 어떤가요?'],
        ],
    },
    fam_home_relaxing_routine: {
        focus: '집에서 쉴 때 평소 무엇을 하며 시간을 보내는지 이야기해 보세요.',
        steps: [
            ['쉬는 시간', '집에서 쉴 시간이 생기면 보통 무엇부터 하나요?'],
            ['이어지는 활동', '그다음에는 무엇을 하며 시간을 보내나요?'],
            ['쉬는 방식', '그 활동을 보통 어떻게 즐기나요?'],
        ],
    },
    fam_park_frequent: {
        focus: '자주 가는 공원의 모습과 그곳에서 평소 하는 활동을 이야기해 보세요.',
        steps: [
            ['공원 소개', '자주 방문하는 공원은 어떤 곳인가요?'],
            ['공원의 모습', '그 공원에서 눈에 띄는 공간이나 풍경은 무엇인가요?'],
            ['평소 하는 활동', '그곳에 가면 보통 무엇을 하나요?'],
        ],
    },
    fam_park_neighborhood: {
        focus: '동네 야외 공원의 풍경을 떠올릴 수 있게 이야기해 보세요.',
        steps: [
            ['공원 떠올리기', '동네에 있는 야외 공원은 어떤 곳인가요?'],
            ['눈에 보이는 풍경', '공원 안과 주변에서 어떤 모습이 보이나요?'],
            ['전체적인 인상', '그 풍경은 어떤 분위기로 느껴지나요?'],
        ],
    },
    fam_neighborhood_current_area: {
        focus: '지금 사는 동네의 주변 장소와 분위기를 이야기해 보세요.',
        steps: [
            ['동네 소개', '지금 사는 동네는 어떤 곳인가요?'],
            ['거리와 주변 장소', '거리에는 무엇이 보이고, 가까이에 어떤 장소가 있나요?'],
            ['동네 분위기', '그런 모습들이 모여 어떤 분위기를 만드나요?'],
        ],
    },
    fam_neighborhood_noticed_change: {
        focus: '동네에서 달라진 한 가지와 그 변화가 일상에 미친 영향을 이야기해 보세요.',
        steps: [
            ['달라진 한 가지', '동네에서 어떤 변화가 눈에 띄었나요?'],
            ['예전과 지금', '같은 장소나 대상이 예전에는 어땠고, 지금은 어떤가요?'],
            ['일상의 변화', '그 변화로 평소 생활이 어떻게 달라졌나요?'],
        ],
    },
    fam_movies_memorable_viewing: {
        focus: '영화를 본 경험 한 번과 그때가 기억에 남는 이유를 이야기해 보세요.',
        steps: [
            ['그때의 상황', '어떤 영화를 언제, 어디에서 봤나요?'],
            ['기억나는 순간', '영화를 보던 때의 어떤 장면이나 순간이 떠오르나요?'],
            ['기억에 남는 이유', '그 경험이 자신에게 어떤 느낌이나 의미였나요?'],
        ],
        reassurance: '영화관에서 본 경험이 아니어도 괜찮아요.',
    },
    fam_movies_viewing_place_preference: {
        focus: '집과 영화관 중 선호하는 쪽과 자신에게 잘 맞는 이유를 이야기해 보세요.',
        steps: [
            ['선호하는 쪽', '선택할 수 있다면 집과 영화관 중 어디를 더 좋아하나요?'],
            ['나에게 맞는 이유', '어떤 점 때문에 그곳에서 보기를 좋아하나요?'],
            ['구체적으로 즐기는 점', '그 장소에서 영화를 볼 때 무엇을 특히 즐기나요?'],
        ],
    },
    fam_cafes_familiar_place: {
        focus: '가본 카페 한 곳의 공간과 분위기를 이야기해 보세요.',
        steps: [
            ['카페 떠올리기', '가본 카페 중 어떤 곳이 떠오르나요?'],
            ['공간의 모습', '카페 안의 공간은 어떻게 생겼나요?'],
            ['분위기', '그 공간에 있으면 어떤 느낌이 드나요?'],
        ],
    },
    fam_cafes_memorable_visit: {
        focus: '카페에서 무엇을 했고, 왜 그 방문이 기억에 남는지 이야기해 보세요.',
        steps: [
            ['그날의 상황', '언제, 어떤 계기로 그 카페에 갔나요?'],
            ['그곳에서 보낸 시간', '무엇을 했나요? 기억나는 장면 하나를 골라 보세요.'],
            ['기억에 남는 이유', '그 순간이 자신에게 어떤 느낌이나 의미였나요?'],
        ],
        reassurance: '꼭 특별한 사건이 없어도 괜찮아요.',
    },
    fam_shopping_everyday_routine: {
        focus: '생활용품을 살 때 평소 준비하고 고르고 구매하는 과정을 이야기해 보세요.',
        steps: [
            ['구매 준비', '필요한 물건을 어떻게 정하나요?'],
            ['물건 고르기', '어디에서 어떤 기준으로 물건을 고르나요?'],
            ['구매하기', '고른 물건을 보통 어떻게 구매하나요?'],
        ],
        reassurance: '온라인이나 매장에서 사는 방식 모두 괜찮아요.',
    },
    fam_shopping_purchase_problem: {
        focus: '구매한 물건의 문제와 대응 과정, 결과를 이야기해 보세요.',
        steps: [
            ['문제 발견', '어떤 물건을 샀고, 무엇이 문제였나요?'],
            ['내가 한 대응', '문제를 알게 된 뒤 무엇을 했나요?'],
            ['그 후의 상황', '그 대응 뒤에 어떤 결과가 있었나요?'],
        ],
        reassurance: '환불이나 교환에 성공한 경험이 아니어도 괜찮아요.',
    },
    fam_transportation_regular_journey: {
        focus: '자주 가는 곳까지 평소 어떤 방법과 경로로 이동하는지 이야기해 보세요.',
        steps: [
            ['출발지와 목적지', '어디에서 출발해 어떤 곳으로 자주 가나요?'],
            ['이동 방법', '보통 어떤 방법으로 이동하나요?'],
            ['이동 경로', '출발해서 도착할 때까지 어떤 길이나 순서를 거치나요?'],
        ],
    },
    fam_transportation_unexpected_delay: {
        focus: '이동 중 예상보다 지체된 경험과 그때의 대응을 이야기해 보세요.',
        steps: [
            ['이동하던 상황', '어디로 가던 중 어떤 지연이 생겼나요?'],
            ['지연의 원인', '무엇 때문에 예상보다 오래 걸렸나요?'],
            ['내가 한 대응', '그 상황에서 무엇을 했나요?'],
        ],
    },
    fam_exercise_regular_activity: {
        focus: '평소 하는 신체 활동 하나의 시간과 장소, 진행 방식을 이야기해 보세요.',
        steps: [
            ['활동 고르기', '평소 몸을 움직이기 위해 어떤 활동을 하나요?'],
            ['시간과 장소', '그 활동을 보통 언제, 어디에서 하나요?'],
            ['평소 진행 방식', '한 번 활동할 때 무엇을 어떤 순서로 하나요?'],
        ],
        reassurance: '걷기나 스트레칭처럼 가벼운 활동도 괜찮아요.',
    },
    fam_exercise_first_try: {
        focus: '새로운 운동이나 신체 활동을 처음 해 본 때와 그때의 느낌을 이야기해 보세요.',
        steps: [
            ['처음 해 본 활동', '어떤 활동을 처음 해 봤나요?'],
            ['그때 있었던 일', '직접 해 보면서 어떤 일이 있었나요?'],
            ['나의 반응', '처음 해 보니 어떤 기분이 들었나요?'],
        ],
        reassurance: '지금까지 계속하는 활동이나 잘하게 된 경험이 아니어도 괜찮아요.',
    },
    fam_technology_useful_app: {
        focus: '도움이 되는 앱 하나의 기능과 자신의 사용 방식, 좋은 점을 이야기해 보세요.',
        steps: [
            ['앱과 주요 기능', '어떤 앱이며, 무엇을 할 수 있나요?'],
            ['내가 쓰는 방식', '일상에서 그 기능을 어떻게 사용하나요?'],
            ['도움이 되는 점', '그 앱이 자신의 어떤 일을 편하게 해 주나요?'],
        ],
    },
    fam_technology_device_problem: {
        focus: '기기나 앱이 잘 작동하지 않았던 상황과 자신의 대응을 이야기해 보세요.',
        steps: [
            ['사용하던 상황', '어떤 기기나 앱으로 무엇을 하던 중이었나요?'],
            ['발생한 문제', '무엇이 예상대로 작동하지 않았나요?'],
            ['내가 한 대응', '그 문제에 어떻게 대응했나요?'],
        ],
        reassurance: '직접 수리에 성공하거나 기술 지식이 있어야 하는 것은 아니에요.',
    },
    fam_weather_preferred_season: {
        focus: '좋아하는 계절의 날씨와 즐기는 활동을 바탕으로 이유를 이야기해 보세요.',
        steps: [
            ['좋아하는 계절', '어느 계절을 가장 좋아하나요?'],
            ['날씨가 좋은 이유', '그 계절의 날씨에서 어떤 점을 좋아하나요?'],
            ['즐기는 활동', '그 계절에 무엇을 하는 것이 즐거운가요?'],
        ],
    },
    fam_free_time_day_off_routine: {
        focus: '정해진 일정이 없는 날의 평소 모습을 아침부터 저녁까지 이야기해 보세요.',
        steps: [
            ['아침 시간', '일정이 없는 날에는 보통 아침을 어떻게 시작하나요?'],
            ['낮 시간', '그다음에는 주로 무엇을 하며 지내나요?'],
            ['저녁과 마무리', '저녁에는 무엇을 하고 하루를 어떻게 마치나요?'],
        ],
        reassurance: '이상적인 휴일을 만들기보다 평소 모습을 떠올려 보세요.',
    },
    "fam_travel_hotel_inquiry": {
        "focus": "숙소 직원에게 직접 문의하듯 필요한 정보를 묻는 질문 세 가지를 해 보세요.",
        "steps": [
            [
                "문의 상황",
                "어떤 숙박을 알아보는지 짧게 알릴까요?"
            ],
            [
                "질문 세 가지",
                "예약 전에 확인하고 싶은 서로 다른 정보 세 가지는 무엇인가요?"
            ],
            [
                "문의 마무리",
                "세 가지를 모두 물었다면 어떻게 인사를 마칠까요?"
            ]
        ],
        "reassurance": "상대방의 답변을 만들어 넣지 않아도 괜찮아요."
    },
    "fam_exercise_class_inquiry": {
        "focus": "수업 담당자에게 자신에게 필요한 정보를 묻는 질문 세 가지를 해 보세요.",
        "steps": [
            [
                "관심 알리기",
                "수업을 알아보고 있다는 말을 어떻게 시작할까요?"
            ],
            [
                "질문 세 가지",
                "참여를 결정하려면 무엇을 세 가지 확인하고 싶나요?"
            ],
            [
                "문의 마무리",
                "필요한 질문을 빠뜨리지 않았는지 확인하고 어떻게 끝낼까요?"
            ]
        ],
        "reassurance": "운동을 잘하거나 헬스장에 다닌 경험이 없어도 괜찮아요."
    },
    "fam_cafes_place_order": {
        "focus": "직원에게 직접 말하듯 음료를 주문하고, 원하는 방식과 가격을 확인해 보세요.",
        "steps": [
            [
                "음료 주문",
                "어떤 음료 하나를 주문하고 싶나요?"
            ],
            [
                "원하는 방식",
                "만드는 방식에서 원하는 점 한 가지는 무엇인가요?"
            ],
            [
                "가격 확인",
                "직원에게 가격을 어떻게 물어볼까요?"
            ]
        ],
        "reassurance": "직원의 대답이나 결제 장면까지 만들 필요는 없어요."
    },
    "fam_technology_app_inquiry": {
        "focus": "지원 담당자에게 기능·비용·여러 기기 사용에 관한 질문을 하나씩 해 보세요.",
        "steps": [
            [
                "기능 질문",
                "앱으로 할 수 있는 일 중 무엇이 궁금한가요?"
            ],
            [
                "비용 질문",
                "이용 비용에 관해 어떤 정보를 확인하고 싶나요?"
            ],
            [
                "기기 사용 질문",
                "여러 기기에서 사용하는 방식에 관해 무엇을 물어볼까요?"
            ]
        ],
        "reassurance": "기술 지식이 없어도 돼요. 궁금한 점을 직접 물어보세요."
    },
    "fam_travel_booking_change": {
        "focus": "호텔 직원에게 일정 변경을 알리고 예약을 바꿀 대안 두 가지를 제안해 보세요.",
        "steps": [
            [
                "상황 설명",
                "어떤 일정이 바뀌어 예약 변경이 필요한가요?"
            ],
            [
                "대안 두 가지",
                "가능할 만한 변경 방법 두 가지를 어떻게 구분해 제안할까요?"
            ],
            [
                "가능 여부 확인",
                "제안한 방법을 이용할 수 있는지 직원에게 어떻게 확인할까요?"
            ]
        ],
        "reassurance": "직원이 변경을 승인했다고 가정하지 않아도 괜찮아요."
    },
    "fam_movies_sold_out_alternatives": {
        "focus": "친구에게 매진 소식을 알리고 대안 두 가지와 선택 질문을 말해 보세요.",
        "steps": [
            [
                "문제 알리기",
                "함께 보려던 상영 회차가 매진됐다는 것을 어떻게 알릴까요?"
            ],
            [
                "대안 두 가지",
                "대신 할 수 있는 서로 다른 계획 두 가지는 무엇인가요?"
            ],
            [
                "친구의 선택 묻기",
                "친구에게 어느 계획이 괜찮은지 어떻게 물어볼까요?"
            ]
        ],
        "reassurance": "친구의 대답을 대신 만들어 말하지 않아도 괜찮아요."
    },
    "fam_shopping_damaged_item_request": {
        "focus": "판매자에게 손상 상태를 알리고 원하는 처리 방법 두 가지를 요청해 보세요.",
        "steps": [
            [
                "문제 설명",
                "어떤 물건이 어떤 상태로 도착했나요?"
            ],
            [
                "처리 방법 두 가지",
                "도움받고 싶은 서로 다른 처리 방법 두 가지는 무엇인가요?"
            ],
            [
                "요청 마무리",
                "어떤 도움을 줄 수 있는지 판매자에게 어떻게 확인할까요?"
            ]
        ],
        "reassurance": "판매자의 승인이나 실제 환불 결과를 만들 필요는 없어요."
    },
    "fam_transportation_delay_message": {
        "focus": "친구에게 늦는 상황을 직접 알리고 만남을 조정할 대안 두 가지를 말해 보세요.",
        "steps": [
            [
                "늦는 상황",
                "이동 중 어떤 지연이 생겼는지 어떻게 알릴까요?"
            ],
            [
                "대안 두 가지",
                "약속을 조정할 수 있는 방법 두 가지는 무엇인가요?"
            ],
            [
                "의견 확인",
                "친구에게 가능한 방법을 알려 달라고 어떻게 부탁할까요?"
            ]
        ],
        "reassurance": "자신이 익숙한 이동 방법을 떠올려도 괜찮아요."
    },
    "fam_free_time_friend_invitation": {
        "focus": "친구에게 함께할 활동·시간·장소를 제안하고 가능한지 물어보세요.",
        "steps": [
            [
                "함께할 활동",
                "친구와 무엇을 함께하고 싶나요?"
            ],
            [
                "시간과 장소",
                "언제, 어디에서 만나자고 제안할까요?"
            ],
            [
                "참여 가능 여부",
                "친구가 함께할 수 있는지 어떻게 물어볼까요?"
            ]
        ],
        "reassurance": "친구가 이미 동의했다고 가정하지 않아도 괜찮아요."
    },
    "fam_neighborhood_lost_bag_help": {
        "focus": "안내 직원에게 가방의 특징·마지막으로 본 장소를 알리고 도움을 부탁해 보세요.",
        "steps": [
            [
                "가방의 특징",
                "어떤 가방인지 알아볼 수 있게 어떻게 설명할까요?"
            ],
            [
                "마지막으로 본 장소",
                "어디에 두고 왔을 수 있는지 어떻게 알릴까요?"
            ],
            [
                "도움 요청",
                "가방을 찾는 데 어떤 도움을 부탁하고 싶나요?"
            ]
        ],
        "reassurance": "상황 속 가방을 떠올려 말하면 돼요. 찾았다는 결말은 필요하지 않아요."
    },
    "fam_technology_privacy_tradeoff": {
        "focus": "앱의 편리함과 개인정보에 대한 입장·양면·주의할 방법을 이야기해 보세요.",
        "steps": [
            [
                "나의 입장",
                "정보를 공유하기 전에 무엇을 가장 중요하게 봐야 한다고 생각하나요?"
            ],
            [
                "이점과 우려",
                "편리한 점과 걱정되는 점을 각각 어떻게 설명할까요?"
            ],
            [
                "주의할 방법",
                "자신의 의견에 맞춰 어떤 주의 방법 한 가지를 제안하고 싶나요?"
            ]
        ],
        "reassurance": "법률이나 기술 용어 없이 자신의 생각으로 이야기해도 괜찮아요."
    },
    "fam_neighborhood_budget_priority": {
        "focus": "한정된 예산에서 우선할 쪽을 고르고 근거와 예상되는 단점을 말해 보세요.",
        "steps": [
            [
                "우선순위 선택",
                "벤치와 주민 행사 중 무엇을 먼저 해야 한다고 생각하나요?"
            ],
            [
                "선택의 근거",
                "그 선택이 주민들에게 어떤 도움이 될까요?"
            ],
            [
                "예상되는 단점",
                "선택 때문에 아쉬워질 수 있는 점 한 가지는 무엇인가요?"
            ]
        ],
        "reassurance": "실제 동네 예산을 알 필요는 없어요. 주어진 조건을 가정해 보세요."
    },
    "fam_travel_responsible_visitors": {
        "focus": "관광이 주민에게 줄 수 있는 영향 한 가지와 관광객의 실천 방법을 말해 보세요.",
        "steps": [
            [
                "문제 떠올리기",
                "관광객의 방문으로 주민이 불편할 수 있는 점은 무엇인가요?"
            ],
            [
                "영향 설명",
                "그 문제가 주민의 일상에 어떤 영향을 줄 수 있을까요?"
            ],
            [
                "실천 방법",
                "관광객이 할 수 있는 현실적인 행동을 하나 이상 제안할까요?"
            ]
        ],
        "reassurance": "통계나 전문 지식 없이도 이유를 붙여 자신의 의견을 말할 수 있어요."
    },
    "fam_music_outdoor_events_opinion": {
        "focus": "야외 공연에 대한 입장과 주민에게 생길 양면, 조절 방법을 이야기해 보세요.",
        "steps": [
            [
                "나의 입장",
                "동네에서 정기적으로 공연을 여는 것을 어떻게 생각하나요?"
            ],
            [
                "장점과 우려",
                "주민에게 좋은 점과 불편할 수 있는 점은 각각 무엇인가요?"
            ],
            [
                "균형 잡는 방법",
                "두 가지를 고려해 어떤 운영 방법을 제안하고 싶나요?"
            ]
        ],
        "reassurance": "한쪽만 완전히 옳다고 결론내리지 않아도 괜찮아요."
    },
    "fam_free_time_self_introduction": {
        "focus": "평소 일상과 좋아하는 활동 한 가지로 자신을 소개해 보세요.",
        "steps": [
            [
                "평소 일상",
                "요즘 하루를 보통 어떻게 보내나요?"
            ],
            [
                "좋아하는 활동",
                "자유로운 시간에 즐겨 하는 것 한 가지는 무엇인가요?"
            ],
            [
                "나를 보여 주는 점",
                "그 활동을 어떻게 즐기는지 조금 더 이야기해 볼까요?"
            ]
        ]
    },
    "fam_shopping_useful_item": {
        "focus": "물건 하나의 모습과 사용하는 방식, 도움이 되는 점을 묘사해 보세요.",
        "steps": [
            [
                "물건의 모습",
                "어떤 물건이며 눈에 띄는 특징은 무엇인가요?"
            ],
            [
                "사용하는 방식",
                "그 물건을 평소 어떻게 쓰나요?"
            ],
            [
                "도움이 되는 점",
                "어떤 일을 할 때 그 물건이 유용한가요?"
            ]
        ]
    },
    "fam_neighborhood_visitor_directions": {
        "focus": "방문객에게 이동 경로와 눈에 띄는 장소 두 곳, 도착할 곳의 특징을 안내해 보세요.",
        "steps": [
            [
                "간단한 이동 경로",
                "공원 입구에서 주민센터까지 어떤 순서로 가면 될까요?"
            ],
            [
                "눈에 띄는 장소 두 곳",
                "길을 찾는 데 도움이 될 장소 두 곳은 무엇인가요?"
            ],
            [
                "도착 확인",
                "목적지에 도착했다는 것을 무엇으로 알아볼 수 있을까요?"
            ]
        ],
        "reassurance": "실제 지도가 필요한 문제는 아니에요. 상황극 속 경로를 정해 안내해 보세요."
    },
    "fam_travel_first_trip_memory": {
        "focus": "기억나는 이른 시기의 여행 한 번과 그때 있었던 일, 느낌을 이야기해 보세요.",
        "steps": [
            [
                "여행의 상황",
                "언제쯤 어디로 갔던 여행이 떠오르나요?"
            ],
            [
                "그때 있었던 일",
                "그곳에서 무엇을 했고 어떤 일이 기억나나요?"
            ],
            [
                "당시의 느낌",
                "그 일을 겪으며 어떤 기분이 들었나요?"
            ]
        ],
        "reassurance": "생애 첫 여행이나 해외여행이어야 하는 것은 아니에요."
    },
    "fam_music_live_performance": {
        "focus": "현장에서 음악을 들었던 한 번의 상황과 기억나는 일, 느낌을 이야기해 보세요.",
        "steps": [
            [
                "공연의 상황",
                "언제, 어디에서 어떤 음악을 직접 들었나요?"
            ],
            [
                "기억나는 순간",
                "그때 일어난 일 중 어떤 순간이 떠오르나요?"
            ],
            [
                "나의 반응",
                "그 순간 어떤 느낌이 들었나요?"
            ]
        ],
        "reassurance": "유료 공연이나 큰 공연장이 아니어도 괜찮아요."
    },
    "fam_home_shared_time_memory": {
        "focus": "집에서 다른 사람과 함께한 일과 그때가 기억에 남는 이유를 이야기해 보세요.",
        "steps": [
            [
                "그때의 상황",
                "어떤 집에서 누구와 시간을 보냈나요?"
            ],
            [
                "함께한 일",
                "함께 무엇을 했고 어떤 장면이 기억나나요?"
            ],
            [
                "기억에 남는 이유",
                "그 시간이 자신에게 어떤 의미였나요?"
            ]
        ],
        "reassurance": "직접 손님을 초대했거나 큰 모임을 연 경험이 아니어도 괜찮아요."
    },
    "fam_transportation_two_methods": {
        "focus": "한 목적지로 가는 두 방법을 이동 시간과 편리함이라는 같은 기준으로 비교해 보세요.",
        "steps": [
            [
                "두 방법 고르기",
                "어디로 가는 어떤 두 가지 방법을 비교할까요?"
            ],
            [
                "걸리는 시간",
                "두 방법은 이동 시간이 어떻게 다른가요?"
            ],
            [
                "편리함",
                "각 방법을 이용할 때 편하거나 불편한 점은 무엇인가요?"
            ]
        ]
    },
    "fam_movies_two_settings_comparison": {
        "focus": "집과 영화관을 같은 기준으로 살펴보고 감상 경험의 차이를 말해 보세요.",
        "steps": [
            [
                "비교 기준",
                "감상 환경에서 어떤 부분을 비교하고 싶나요?"
            ],
            [
                "두 장소의 차이",
                "그 부분이 집에서는 어떻고 영화관에서는 어떤가요?"
            ],
            [
                "경험의 차이",
                "환경이 달라지면 영화를 보는 느낌이나 방식은 어떻게 달라지나요?"
            ]
        ],
        "reassurance": "반드시 더 좋아하는 쪽을 고를 필요는 없어요."
    },
    "fam_technology_communication_change": {
        "focus": "사람들과 연락하는 방식의 이전 모습·현재 모습·일상에 미친 영향을 이야기해 보세요.",
        "steps": [
            [
                "이전 방식",
                "예전에는 사람들과 주로 어떻게 연락했나요?"
            ],
            [
                "지금의 방식",
                "지금은 그 방식이 어떻게 달라졌나요?"
            ],
            [
                "일상에 미친 영향",
                "연락 방식이 바뀌면서 생활은 어떻게 달라졌나요?"
            ]
        ]
    },
    "fam_free_time_leisure_change": {
        "focus": "여가 활동에서 달라진 한 가지를 골라 이전과 현재, 일상의 차이를 말해 보세요.",
        "steps": [
            [
                "어릴 때의 활동",
                "어릴 때 여가 시간에 하던 어떤 활동이 떠오르나요?"
            ],
            [
                "지금의 활동",
                "지금은 그 시간을 어떻게 다르게 보내나요?"
            ],
            [
                "일상의 차이",
                "이 변화가 현재 생활에 어떤 영향을 주었나요?"
            ]
        ]
    },
    "fam_travel_planning_preference": {
        "focus": "자세한 일정과 유연한 계획 중 선호하는 방식과 나에게 맞는 이유를 말해 보세요.",
        "steps": [
            [
                "선호하는 방식",
                "여행 계획은 어느 쪽이 자신에게 더 잘 맞나요?"
            ],
            [
                "그 방식의 좋은 점",
                "어떤 점 때문에 그 방식을 좋아하나요?"
            ],
            [
                "이유 구체화",
                "그 장점이 여행할 때 어떻게 도움이 될까요?"
            ]
        ]
    },
    "fam_weather_outdoor_plan_problem": {
        "focus": "날씨가 야외 계획을 어떻게 바꿨고, 자신이 어떻게 대응했는지 이야기해 보세요.",
        "steps": [
            [
                "원래 계획과 문제",
                "무엇을 하려 했고, 어떤 날씨 때문에 문제가 생겼나요?"
            ],
            [
                "내가 한 대응",
                "계획을 바꾸거나 상황에 대응하려고 무엇을 했나요?"
            ],
            [
                "그 후의 상황",
                "그날의 활동은 어떻게 마무리됐나요?"
            ]
        ],
        "reassurance": "큰 재난이나 특별한 사건이 아니라도 괜찮아요."
    },
    "fam_people_close_person_description": {
        "focus": "이름보다 그 사람의 특징이 드러나게 말해보세요.",
        "steps": [
            [
                "관계 소개",
                "누구를 떠올렸나요? 어떤 사이인지 짧게 소개해보세요."
            ],
            [
                "특징 묘사",
                "그 사람의 성격이나 습관 중 무엇이 가장 먼저 떠오르나요?"
            ],
            [
                "작은 장면",
                "그 특징이 드러나는 평소 행동을 하나 덧붙여보세요."
            ]
        ]
    },
    "fam_people_helpful_advice_experience": {
        "focus": "조언의 내용과 그 뒤에 달라진 행동을 연결해보세요.",
        "steps": [
            [
                "당시 상황",
                "어떤 고민이나 선택 때문에 조언이 필요했나요?"
            ],
            [
                "조언과 행동",
                "어떤 말을 듣고 실제로 무엇을 해봤나요?"
            ],
            [
                "결과와 느낌",
                "그 행동의 결과는 어땠고, 왜 도움이 되었다고 느꼈나요?"
            ]
        ]
    },
    "fam_people_communication_preference": {
        "focus": "한 가지 방식을 고른 뒤 자신의 생활과 연결해보세요.",
        "steps": [
            [
                "선호 선택",
                "문자와 통화 중 평소 더 편한 방식은 무엇인가요?"
            ],
            [
                "개인적인 이유",
                "시간, 표현 방식, 편안함 중 어떤 점 때문에 좋아하나요?"
            ],
            [
                "사용 장면",
                "그 방식이 특히 잘 맞는 상황을 하나 떠올려보세요."
            ]
        ]
    },
    "fam_people_friendship_change": {
        "focus": "같은 친구 관계를 기준으로 이전과 지금을 비교해보세요.",
        "steps": [
            [
                "이전 모습",
                "예전에는 친구와 얼마나 자주, 어떤 방식으로 만났나요?"
            ],
            [
                "지금 모습",
                "지금은 연락이나 만남의 방식이 어떻게 달라졌나요?"
            ],
            [
                "변화의 영향",
                "그 차이가 친밀함이나 관계 유지에 어떤 영향을 주었나요?"
            ]
        ]
    },
    "fam_work_workspace_description": {
        "focus": "현재 직장이 없어도 자신이 아는 업무 공간을 떠올려보세요.",
        "steps": [
            [
                "장소 소개",
                "어떤 일을 하는 공간이며, 자신은 어떻게 알고 있나요?"
            ],
            [
                "공간 묘사",
                "책상, 작업 구역, 주변 분위기 중 무엇이 눈에 띄나요?"
            ],
            [
                "활동 연결",
                "사람들은 그 공간을 어떻게 이용하며 일하나요?"
            ]
        ]
    },
    "fam_work_workday_routine": {
        "focus": "특별한 하루보다 평소 반복되는 순서에 집중해보세요.",
        "steps": [
            [
                "시작",
                "일을 시작하기 전에 무엇을 준비하거나 확인하나요?"
            ],
            [
                "주요 업무",
                "하루 중 가장 많은 시간을 쓰는 일은 무엇인가요?"
            ],
            [
                "마무리",
                "끝날 때 어떤 정리나 확인을 하며 하루를 마치나요?"
            ]
        ]
    },
    "fam_work_work_task_problem": {
        "focus": "문제의 크기보다 자신이 취한 행동이 보이게 말해보세요.",
        "steps": [
            [
                "문제 발생",
                "어떤 일을 마치려던 중 무엇이 막혔나요?"
            ],
            [
                "대응 과정",
                "먼저 무엇을 해봤고, 필요하면 누구에게 도움을 구했나요?"
            ],
            [
                "결과",
                "일은 어떻게 마무리되었고, 다음에는 무엇을 달리하고 싶나요?"
            ]
        ]
    },
    "fam_work_deadline_negotiation": {
        "focus": "동료에게 직접 말하듯 상황과 대안 두 가지를 전달해보세요.",
        "steps": [
            [
                "상황 알리기",
                "어느 부분에 시간이 더 필요하며 그 이유는 무엇인가요?"
            ],
            [
                "대안 두 가지",
                "일정이나 업무 분담을 어떻게 바꿀지 두 가지 방법을 제안해보세요."
            ],
            [
                "의견 묻기",
                "제안 중 가능한 방법이 있는지 동료에게 물어보세요."
            ]
        ]
    },
    "fam_study_learning_routine": {
        "focus": "자신이 실제로 반복하는 공부의 순서를 설명해보세요.",
        "steps": [
            [
                "준비",
                "무엇을 공부하며, 시작하기 전에 어떤 자료를 준비하나요?"
            ],
            [
                "학습 과정",
                "읽기, 듣기, 문제 풀기 중 실제로 무엇을 어떤 순서로 하나요?"
            ],
            [
                "확인과 복습",
                "배운 것을 어떻게 확인하고 다음 공부로 이어가나요?"
            ]
        ]
    },
    "fam_study_learning_achievement": {
        "focus": "처음의 어려움에서 작은 성취까지 흐름을 이어보세요.",
        "steps": [
            [
                "학습 목표",
                "무엇을 배우고 있었으며, 처음에는 어느 부분이 어려웠나요?"
            ],
            [
                "노력",
                "발전하기 위해 어떤 연습이나 공부를 계속했나요?"
            ],
            [
                "성취",
                "어떤 순간에 발전을 느꼈고, 그때 기분은 어땠나요?"
            ]
        ]
    },
    "fam_study_study_methods_comparison": {
        "focus": "같은 두 기준으로 두 공부 방식을 나란히 비교해보세요.",
        "steps": [
            [
                "비교 대상",
                "혼자 공부할 때와 함께 공부할 때의 모습을 짧게 소개해보세요."
            ],
            [
                "집중의 차이",
                "방해 요소나 속도 조절 면에서 어떤 차이가 있나요?"
            ],
            [
                "피드백의 차이",
                "모르는 부분을 확인하거나 의견을 받는 방법은 어떻게 다른가요?"
            ]
        ]
    },
    "fam_study_course_inquiry": {
        "focus": "담당자에게 확인하고 싶은 내용을 세 가지로 나눠 물어보세요.",
        "steps": [
            [
                "관심 밝히기",
                "어떤 언어나 창작 강좌에 관심이 있는지 말해보세요."
            ],
            [
                "질문 세 가지",
                "수준, 수업 방식, 준비물처럼 결정에 필요한 질문 세 가지를 해보세요."
            ],
            [
                "마무리",
                "안내를 부탁하는 말로 마무리해보세요. 담당자의 답을 만들 필요는 없어요."
            ]
        ]
    },
    "fam_cooking_dish_preparation_process": {
        "focus": "복잡한 요리가 아니어도 자신이 아는 과정을 순서대로 말해보세요.",
        "steps": [
            [
                "음식과 재료",
                "어떤 음식이며 주로 어떤 재료가 필요한가요?"
            ],
            [
                "준비와 조리",
                "재료를 준비한 뒤 어떤 순서로 조리하나요?"
            ],
            [
                "완성과 확인",
                "다 되었다는 것을 어떻게 확인하고 어떻게 내놓나요?"
            ]
        ]
    },
    "fam_cooking_first_attempt": {
        "focus": "처음 시도한 요리에서 기억나는 순간을 중심으로 말해보세요.",
        "steps": [
            [
                "도전 계기",
                "무엇을 누구를 위해 처음 만들어 보았나요?"
            ],
            [
                "진행 과정",
                "만드는 동안 예상과 달랐거나 기억에 남는 일은 무엇인가요?"
            ],
            [
                "결과와 반응",
                "음식은 어떻게 되었고, 자신이나 함께 먹은 사람은 어떻게 느꼈나요?"
            ]
        ]
    },
    "fam_cooking_meal_sensory_description": {
        "focus": "조리법보다 직접 보고 먹을 때 느끼는 특징을 떠올려보세요.",
        "steps": [
            [
                "음식 소개",
                "어떤 음식이며, 접시에 담긴 모습은 어떤가요?"
            ],
            [
                "향과 맛",
                "어떤 냄새가 나고, 첫입에서 어떤 맛이 느껴지나요?"
            ],
            [
                "식감",
                "씹거나 마실 때 어떤 느낌이며, 어떤 특징이 가장 인상적인가요?"
            ]
        ]
    },
    "fam_cooking_school_skills_opinion": {
        "focus": "입장을 밝힌 뒤 이유와 실행할 때의 어려움을 함께 다뤄보세요.",
        "steps": [
            [
                "내 입장",
                "학교에서 요리를 가르치는 것에 찬성하나요, 다른 생각이 있나요?"
            ],
            [
                "이유",
                "생활이나 학습에 어떤 도움이 되거나 어려움이 생길 수 있나요?"
            ],
            [
                "현실적인 조건",
                "공간, 시간, 재료 등 실행할 때 고려할 점 한 가지를 말해보세요."
            ]
        ]
    },
    "fam_restaurants_restaurant_description": {
        "focus": "그곳에서 식사하는 모습이 떠오르도록 설명해보세요.",
        "steps": [
            [
                "식당 소개",
                "어떤 종류의 식당이며 대표적인 음식은 무엇인가요?"
            ],
            [
                "식사 분위기",
                "좌석, 소리, 손님들의 모습은 어떤가요?"
            ],
            [
                "서비스",
                "주문하고 음식을 받는 방식에서 어떤 특징이 있나요?"
            ]
        ]
    },
    "fam_restaurants_memorable_meal_experience": {
        "focus": "식당의 일반적인 소개보다 그날의 식사 경험을 이야기해보세요.",
        "steps": [
            [
                "그날의 자리",
                "언제 누구와 어떤 이유로 식당에 갔나요?"
            ],
            [
                "기억나는 일",
                "음식이나 식사 중 어떤 순간이 특별했나요?"
            ],
            [
                "의미와 느낌",
                "그날의 식사가 왜 기억에 남고, 어떤 기분이 들었나요?"
            ]
        ]
    },
    "fam_restaurants_wrong_order_request": {
        "focus": "직원에게 직접 상황을 설명하고 원하는 조치를 요청해보세요.",
        "steps": [
            [
                "상황 알리기",
                "음식이 주문과 다르다는 점을 어떻게 정중하게 알릴까요?"
            ],
            [
                "차이 설명",
                "무엇을 주문했고, 실제로는 무엇이 나왔나요?"
            ],
            [
                "수정 요청",
                "어떤 음식으로 바로잡아 주길 원하는지 분명하게 요청해보세요."
            ]
        ]
    },
    "fam_restaurants_dining_setting_preference": {
        "focus": "자신이 편하게 식사할 수 있는 분위기를 골라 이유를 붙여보세요.",
        "steps": [
            [
                "선호 선택",
                "두 분위기 중 평소 어느 쪽을 더 좋아하나요?"
            ],
            [
                "이유",
                "대화, 편안함, 활기 중 어떤 점이 선택에 영향을 주나요?"
            ],
            [
                "어울리는 상황",
                "그 분위기를 특히 찾게 되는 식사 상황을 하나 말해보세요."
            ]
        ]
    },
    "fam_health_clinic_description": {
        "focus": "진료 내용보다 병원 공간과 이용 모습을 설명해보세요.",
        "steps": [
            [
                "장소 소개",
                "어떤 병원을 떠올렸으며 공간의 첫인상은 어떤가요?"
            ],
            [
                "공간 배치",
                "접수대와 대기 공간에는 무엇이 있고 어떻게 배치되어 있나요?"
            ],
            [
                "이용 동선",
                "방문자는 들어와서 어느 공간을 어떤 순서로 이용하나요?"
            ]
        ]
    },
    "fam_health_rest_routine": {
        "focus": "다른 사람에게 권하기보다 자신의 저녁 습관을 말해보세요.",
        "steps": [
            [
                "시작 시점",
                "언제부터 하루를 마무리하고 쉬기 시작하나요?"
            ],
            [
                "평소 순서",
                "잠들기 전 반복해서 하는 행동을 순서대로 설명해보세요."
            ],
            [
                "개인적인 느낌",
                "그중 무엇이 가장 편안하고, 왜 자신의 생활에 잘 맞나요?"
            ]
        ]
    },
    "fam_health_healthcare_access_change": {
        "focus": "예약이나 방문 정보 확인의 이전과 지금을 비교해보세요.",
        "steps": [
            [
                "이전 준비",
                "예전에는 진료 시간이나 방문 순서를 어떻게 알아봤나요?"
            ],
            [
                "지금 준비",
                "지금은 같은 일을 어떤 방식으로 준비하나요?"
            ],
            [
                "생활의 변화",
                "준비 시간이나 편리함에서 어떤 차이가 생겼나요?"
            ]
        ]
    },
    "fam_health_appointment_inquiry": {
        "focus": "진료 판단 대신 첫 방문에 필요한 정보를 세 가지 물어보세요.",
        "steps": [
            [
                "문의 목적",
                "첫 방문을 준비하고 있다는 점을 직원에게 말해보세요."
            ],
            [
                "질문 세 가지",
                "방문 가능 시간, 접수 방법, 준비할 것에 대해 세 가지 질문을 해보세요."
            ],
            [
                "마무리",
                "안내를 부탁하며 마무리해보세요. 직원의 대답을 대신 만들지 않아도 돼요."
            ]
        ]
    },
    "fam_public_services_library_use_routine": {
        "focus": "자신이 이용하는 도서관의 절차를 순서대로 설명해보세요.",
        "steps": [
            [
                "책 찾기",
                "어떤 책을 찾으며, 원하는 책의 위치를 어떻게 알아보나요?"
            ],
            [
                "대출",
                "선택한 책을 빌리기 위해 무엇을 하나요?"
            ],
            [
                "반납",
                "다 읽은 책은 언제 어떤 방식으로 돌려주나요?"
            ]
        ]
    },
    "fam_public_services_postal_delivery_problem": {
        "focus": "물건의 상태보다 배송 과정의 문제와 대응에 집중해보세요.",
        "steps": [
            [
                "문제 확인",
                "어떤 소포를 기다렸고, 배송에 어떤 문제가 생겼나요?"
            ],
            [
                "확인과 대응",
                "배송 상황을 어떻게 알아보고 어떤 조치를 취했나요?"
            ],
            [
                "최종 결과",
                "소포는 어떻게 되었고, 그 과정에서 무엇을 느꼈나요?"
            ]
        ]
    },
    "fam_public_services_banking_channels_comparison": {
        "focus": "상품 선택보다 서비스를 이용하는 방식의 차이를 말해보세요.",
        "steps": [
            [
                "두 방식",
                "창구와 온라인 서비스를 각각 어떻게 이용하는지 소개해보세요."
            ],
            [
                "접근성 비교",
                "시간이나 장소의 제약은 두 방식에서 어떻게 다른가요?"
            ],
            [
                "업무 비교",
                "직원의 도움이 필요한 일과 혼자 처리하는 일에 어떤 차이가 있나요?"
            ]
        ]
    },
    "fam_public_services_library_lost_book_request": {
        "focus": "책을 빌린 사람으로서 상황을 알리고 처리 방법을 물어보세요.",
        "steps": [
            [
                "문제 알리기",
                "빌린 책을 찾지 못하고 있다는 점을 어떻게 설명할까요?"
            ],
            [
                "상황 설명",
                "언제부터 찾지 못했고, 확인해 본 곳은 어디인가요?"
            ],
            [
                "절차 문의",
                "다음에 무엇을 해야 하는지 물어보세요. 보상 규정을 지어낼 필요는 없어요."
            ]
        ]
    },
    "fam_celebrations_annual_event_description": {
        "focus": "특정 하루의 사건보다 행사의 평소 모습을 소개해보세요.",
        "steps": [
            [
                "행사 소개",
                "무슨 행사이며 보통 언제 어디서 열리나요?"
            ],
            [
                "주요 활동",
                "사람들은 무엇을 준비하고 어떤 활동에 참여하나요?"
            ],
            [
                "분위기",
                "행사 현장은 어떤 분위기이며 무엇이 특징적인가요?"
            ]
        ]
    },
    "fam_celebrations_festival_memory": {
        "focus": "축제에 갔던 특정 하루의 장면을 떠올려보세요.",
        "steps": [
            [
                "방문 배경",
                "어떤 축제에 언제 누구와 갔나요?"
            ],
            [
                "그날의 사건",
                "어떤 활동을 했고, 가장 기억나는 순간은 무엇인가요?"
            ],
            [
                "반응",
                "그 순간을 어떻게 느꼈고, 왜 지금도 기억하나요?"
            ]
        ]
    },
    "fam_celebrations_celebrations_change": {
        "focus": "한 종류의 기념일을 정해 이전과 지금을 비교해보세요.",
        "steps": [
            [
                "이전 방식",
                "예전에는 그날을 누구와 어떻게 기념했나요?"
            ],
            [
                "지금 방식",
                "지금은 모이는 방식이나 준비에서 무엇이 달라졌나요?"
            ],
            [
                "변화의 의미",
                "그 차이가 참여하는 사람이나 분위기에 어떤 영향을 주나요?"
            ]
        ]
    },
    "fam_celebrations_inclusive_event_opinion": {
        "focus": "참여하기 어려운 이유 하나와 바꿀 수 있는 점 두 가지를 연결해보세요.",
        "steps": [
            [
                "참여의 어려움",
                "어떤 행사 환경이 조용한 활동을 선호하는 사람에게 부담이 될까요?"
            ],
            [
                "조정 두 가지",
                "공간이나 프로그램에서 바꿀 수 있는 점 두 가지를 제안해보세요."
            ],
            [
                "의견과 효과",
                "그 조정이 왜 필요하며, 참여 경험을 어떻게 바꿀 수 있을까요?"
            ]
        ]
    },
    "fam_sports_watched_sport_description": {
        "focus": "전문 규칙보다 관람할 때 눈에 보이는 경기 모습을 말해보세요.",
        "steps": [
            [
                "종목 소개",
                "어떤 스포츠이며, 선수나 팀은 무엇을 목표로 하나요?"
            ],
            [
                "경기 모습",
                "경기 중 자주 보이는 움직임이나 장면은 무엇인가요?"
            ],
            [
                "관람 포인트",
                "관중으로서 어떤 점을 보면 경기 흐름을 따라갈 수 있나요?"
            ]
        ]
    },
    "fam_sports_memorable_match_experience": {
        "focus": "경기 전체보다 기억나는 한 장면과 반응을 중심으로 말해보세요.",
        "steps": [
            [
                "관람 배경",
                "어떤 경기를 어디서 누구와 봤나요?"
            ],
            [
                "주요 장면",
                "경기 중 어떤 순간이 가장 기억에 남나요?"
            ],
            [
                "나의 반응",
                "그때 어떻게 반응했고, 왜 특별한 장면으로 남았나요?"
            ]
        ]
    },
    "fam_sports_viewing_options_comparison": {
        "focus": "관람 경험과 접근 편의를 같은 기준으로 비교해보세요.",
        "steps": [
            [
                "두 방식 소개",
                "현장 관람과 화면 관람의 환경을 짧게 소개해보세요."
            ],
            [
                "경험 비교",
                "현장감, 시야, 해설에서 어떤 차이가 있나요?"
            ],
            [
                "접근 비교",
                "이동, 시간, 준비 과정은 각각 어떻게 다른가요?"
            ]
        ]
    },
    "fam_sports_event_inquiry": {
        "focus": "경기장에 가기 전에 필요한 정보를 세 가지 물어보세요.",
        "steps": [
            [
                "관심 표현",
                "어떤 경기의 관람 정보를 알아보려는지 말해보세요."
            ],
            [
                "질문 세 가지",
                "입장권, 좌석, 입장 시간 등 준비에 필요한 질문 세 가지를 해보세요."
            ],
            [
                "마무리",
                "안내를 부탁하는 말로 마쳐보세요. 실제 구매나 직원의 답은 필요 없어요."
            ]
        ]
    },
    "fam_environment_recycling_routine": {
        "focus": "자신이 사는 곳에서 실제로 하는 방식을 설명해보세요.",
        "steps": [
            [
                "배출 준비",
                "어떤 물건을 모으며, 내놓기 전에 무엇을 하나요?"
            ],
            [
                "분류",
                "사는 곳에서 물건을 어떤 기준이나 용기에 나누나요?"
            ],
            [
                "내놓기",
                "어디에 언제 내놓으며, 마지막으로 무엇을 확인하나요?"
            ]
        ]
    },
    "fam_environment_shared_space_improvement": {
        "focus": "작은 변화라도 어떤 행동이 공간을 바꾸었는지 이야기해보세요.",
        "steps": [
            [
                "이전 상황",
                "어떤 공간에 손볼 부분이 있었고, 누가 참여했나요?"
            ],
            [
                "실제 행동",
                "깨끗이 하거나 정리하는 등 구체적으로 무엇을 했나요?"
            ],
            [
                "달라진 모습",
                "공간이나 이용하는 사람들의 반응이 어떻게 바뀌었나요?"
            ]
        ]
    },
    "fam_environment_habit_change": {
        "focus": "습관 한 가지를 골라 바꾸기 전과 후를 비교해보세요.",
        "steps": [
            [
                "바꾸기 전",
                "이전에는 어떤 물건을 쓰거나 버리는 습관이 있었나요?"
            ],
            [
                "바꾼 방식",
                "지금은 같은 상황에서 무엇을 다르게 하나요?"
            ],
            [
                "체감한 차이",
                "쓰레기 양이나 준비 과정에서 어떤 변화를 느꼈나요?"
            ]
        ]
    },
    "fam_environment_reusable_packaging_opinion": {
        "focus": "입장에 근거를 붙이고, 실행하기 어려운 점도 함께 고려해보세요.",
        "steps": [
            [
                "의견과 장점",
                "재사용 포장을 장려하는 데 어떤 입장이며, 어떤 이점이 있나요?"
            ],
            [
                "어려움",
                "손님이나 가게 입장에서 무엇이 번거롭거나 어려울 수 있나요?"
            ],
            [
                "실행 방법",
                "그 어려움을 줄이면서 실천할 수 있는 방법을 제안해보세요."
            ]
        ]
    },
    "fam_clothing_clothing_choice_routine": {
        "focus": "옷의 목록보다 고르는 기준과 순서에 집중해보세요.",
        "steps": [
            [
                "상황 확인",
                "옷을 고르기 전에 날씨와 일정을 어떻게 확인하나요?"
            ],
            [
                "선택 과정",
                "기본 옷을 고른 뒤 색이나 편안함을 어떻게 맞추나요?"
            ],
            [
                "마지막 점검",
                "외출하기 전에 신발이나 겉옷 등 무엇을 확인하나요?"
            ]
        ]
    },
    "fam_clothing_special_outfit_experience": {
        "focus": "한 번의 옷 선택 과정을 그날의 상황과 연결해보세요.",
        "steps": [
            [
                "그날의 상황",
                "어떤 자리였으며, 옷에 신경 쓰게 된 이유는 무엇인가요?"
            ],
            [
                "선택",
                "어떤 옷들을 고민했고, 무엇을 기준으로 골랐나요?"
            ],
            [
                "결과",
                "실제로 입고 갔을 때 편안함이나 기분은 어땠나요?"
            ]
        ]
    },
    "fam_clothing_style_change": {
        "focus": "자신의 스타일을 이전과 지금의 같은 기준으로 비교해보세요.",
        "steps": [
            [
                "이전 스타일",
                "예전에는 어떤 종류나 분위기의 옷을 즐겨 입었나요?"
            ],
            [
                "현재 스타일",
                "지금은 무엇을 더 자주 입고, 어떤 계기로 달라졌나요?"
            ],
            [
                "변화의 영향",
                "선택 과정이나 생활의 편안함은 어떻게 달라졌나요?"
            ]
        ]
    },
    "fam_clothing_repair_or_replace_opinion": {
        "focus": "단순한 취향보다 수선을 장려할 이유와 한계를 말해보세요.",
        "steps": [
            [
                "입장",
                "옷 수선을 장려하는 데 어떤 생각을 갖고 있나요?"
            ],
            [
                "근거",
                "비용, 사용 기간, 생활 습관 면에서 어떤 이유가 있나요?"
            ],
            [
                "한계",
                "어떤 상태나 상황에서는 수선하기 어렵다고 생각하나요?"
            ]
        ]
    },
    "fam_media_news_use_routine": {
        "focus": "특정 뉴스의 사실관계보다 자신이 소식을 접하는 순서를 설명해보세요.",
        "steps": [
            [
                "접하는 때와 곳",
                "언제 어떤 매체에서 뉴스를 보기 시작하나요?"
            ],
            [
                "선택과 확인",
                "어떤 기사를 골라 보고, 궁금한 내용은 어떻게 더 확인하나요?"
            ],
            [
                "마무리",
                "읽거나 본 내용을 저장하거나 다른 사람과 이야기하기도 하나요?"
            ]
        ]
    },
    "fam_media_news_formats_comparison": {
        "focus": "내용의 깊이와 정보 접근 속도를 각각 비교해보세요.",
        "steps": [
            [
                "형식 소개",
                "글 기사와 영상 뉴스는 각각 어떤 방식으로 내용을 전달하나요?"
            ],
            [
                "정보의 깊이",
                "설명이나 배경을 자세히 이해하는 데 어떤 차이가 있나요?"
            ],
            [
                "속도",
                "필요한 부분을 빠르게 찾거나 훑어볼 때는 어떻게 다른가요?"
            ]
        ]
    },
    "fam_media_content_discovery_change": {
        "focus": "여가 전체보다 새로운 프로그램을 발견하는 경로에 집중해보세요.",
        "steps": [
            [
                "이전 경로",
                "예전에는 새 프로그램 소식을 주로 어디서 들었나요?"
            ],
            [
                "현재 경로",
                "지금은 어떤 사람이나 기능을 통해 프로그램을 발견하나요?"
            ],
            [
                "선택의 변화",
                "그 변화 때문에 시도하는 프로그램의 범위가 어떻게 달라졌나요?"
            ]
        ]
    },
    "fam_media_streaming_access_request": {
        "focus": "서비스 담당자에게 증상과 필요한 도움을 직접 전달해보세요.",
        "steps": [
            [
                "문제 소개",
                "이미 이용하던 서비스에서 언제부터 무엇이 되지 않나요?"
            ],
            [
                "상황 설명",
                "접속할 때 어떤 화면이나 반응이 나오는지 설명해보세요."
            ],
            [
                "도움 요청",
                "확인할 사항과 다음 절차를 물어보세요. 계정 정보나 결제는 필요 없어요."
            ]
        ]
    },
    "fam_travel_future_trip_plan": {
        "focus": "다녀온 경험 대신 앞으로 해 보고 싶은 여행을 그려보세요.",
        "steps": [
            [
                "목적지",
                "어디로 가고 싶으며, 그 장소가 끌리는 이유는 무엇인가요?"
            ],
            [
                "계획한 활동",
                "도착하면 어떤 활동을 어떤 순서로 해 보고 싶나요?"
            ],
            [
                "기대하는 점",
                "그 활동을 통해 어떤 경험이나 기분을 얻고 싶나요?"
            ]
        ]
    },
    "fam_free_time_persuade_shared_activity": {
        "focus": "단순한 초대에 그치지 않고 친구가 망설이는 이유를 반영해보세요.",
        "steps": [
            [
                "걱정 인정",
                "피곤한 친구의 상태를 어떻게 이해하고 있다는 말로 시작할까요?"
            ],
            [
                "가벼운 제안",
                "부담 없이 함께 할 수 있는 어떤 활동을 제안할까요?"
            ],
            [
                "절충안",
                "시간이나 거리 등을 줄여 친구가 편하게 선택할 수 있게 해보세요."
            ]
        ]
    },
};
// A wording variant can ask for a more specific detail within the same intent.
const VARIANT_HINTS = {
    var_music_2: {
        focus: '음악을 듣는 평소 방식과 좋아하는 아티스트나 장르를 이야기해 보세요.',
        steps: [
            ['평소 듣는 방식', '일상에서 음악을 보통 어떻게 듣나요?'],
            ['좋아하는 음악', '특히 좋아하는 아티스트나 장르가 있나요?'],
            ['구체적인 모습', '그 음악을 평소 어떻게 즐기는지 조금 더 이야기해 볼까요?'],
        ],
    },
    var_cafes_familiar_place_2: {
        focus: '방문해 본 카페의 공간 배치와 주변 모습, 전체적인 느낌을 이야기해 보세요.',
        steps: [
            ['카페 떠올리기', '방문해 본 카페 중 어떤 곳이 떠오르나요?'],
            ['배치와 주변 모습', '공간은 어떻게 배치되어 있고, 주변에는 무엇이 보이나요?'],
            ['전체적인 느낌', '그곳은 어떤 분위기로 느껴지나요?'],
        ],
    },
    var_transportation_unexpected_delay_2: {
        focus: '지연된 이동의 상황과 대응, 이후의 결과를 이야기해 보세요.',
        steps: [
            ['지연된 상황', '어디로 가던 중 무엇 때문에 예상보다 오래 걸렸나요?'],
            ['내가 한 대응', '그 상황에 어떻게 대응했나요?'],
            ['그 후의 상황', '대응한 뒤에는 어떻게 되었나요?'],
        ],
    },
    var_technology_device_problem_2: {
        focus: '기기나 앱의 문제와 대응, 그 후의 상황을 이야기해 보세요.',
        steps: [
            ['발생한 문제', '어떤 기기나 앱을 사용하다 무엇이 잘못됐나요?'],
            ['내가 한 대응', '문제가 생긴 뒤 무엇을 했나요?'],
            ['그 후의 상황', '대응한 뒤에는 어떻게 되었나요?'],
        ],
        reassurance: '직접 수리에 성공하거나 기술 지식이 있어야 하는 것은 아니에요.',
    },
};
function getAnswerFlowHint(familyId, variant) {
    if (variant.id.startsWith('var_survey_'))
        return (0, surveyQuestions_1.getSurveyAnswerFlowHint)(familyId, variant);
    if (exports.HINT_REVIEWED_VARIANT_VERSIONS[variant.id] !== variant.variant_version)
        return null;
    const reviewed = questions_1.QUESTION_CATALOG.variants.find(item => item.id === variant.id);
    if (!reviewed || reviewed.selection_status !== 'active' || reviewed.production_eligible !== 1 ||
        reviewed.family_id !== familyId || variant.family_id !== familyId ||
        reviewed.variant_version !== variant.variant_version || reviewed.prompt_en !== variant.prompt_en)
        return null;
    return VARIANT_HINTS[variant.id] ?? exports.ANSWER_FLOW_HINTS[familyId] ?? null;
}
