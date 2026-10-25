import { QuestionFamily, QuestionVariant, TaskType } from '../domain/types';
import { TOPIC_DISPLAY } from './topics';
import { REPORTED_QUESTIONS } from './questions/reported';
import { QUESTION_SOURCES } from './questionSources';

/** Learning labels, not an official numbered OPIc taxonomy. */
export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  description: '묘사', routine: '일상·절차', experience: '과거 경험', comparison: '비교',
  problem_solution: '문제 대응 경험', change_over_time: '시간에 따른 변화',
  preference_reason: '선호·이유', roleplay: '롤플레이', opinion: '의견·이슈',
};

// Preparation categories only. App topic preferences are not the official Background Survey.
// A roleplay complication and an unexpected topic remain independent axes.
export const UNEXPECTED_PREP_TOPICS: ReadonlySet<string> = new Set([
  'transportation', 'technology', 'weather', 'health', 'public_services', 'celebrations',
  'environment', 'clothing', 'media', 'hotels', 'banking', 'household', 'housing', 'geography', 'industry', 'furniture', 'appointments', 'salon',
]);

const ROLEPLAY_DETAILS: Readonly<Record<string, string>> = {
  fam_travel_hotel_inquiry: '질문하기', fam_travel_booking_change: '변경 요청',
  fam_neighborhood_lost_bag_help: '도움 요청', fam_neighborhood_visitor_directions: '길 안내',
  fam_movies_sold_out_alternatives: '문제 해결', fam_cafes_place_order: '주문하기',
  fam_shopping_damaged_item_request: '문제 해결', fam_transportation_delay_message: '문제 해결',
  fam_exercise_class_inquiry: '질문하기', fam_technology_app_inquiry: '질문하기',
  fam_free_time_friend_invitation: '초대·제안', fam_free_time_persuade_shared_activity: '설득·절충',
  fam_work_deadline_negotiation: '일정 조율', fam_study_course_inquiry: '질문하기',
  fam_restaurants_wrong_order_request: '문제 해결', fam_health_appointment_inquiry: '질문하기',
  fam_public_services_library_lost_book_request: '문제 해결', fam_sports_event_inquiry: '질문하기',
  fam_media_streaming_access_request: '문제 해결',
};

export function getQuestionPresentation(family: QuestionFamily, variant?: QuestionVariant) {
  const reported = REPORTED_QUESTIONS.find(entry => `fam_${entry.key}` === family.id &&
    entry.topic === family.topic && entry.type === family.task_type && family.version === 1);
  const detail = reported?.detail ?? ROLEPLAY_DETAILS[family.id];
  const task = TASK_TYPE_LABELS[family.task_type] ?? '말하기';
  const evidenceMatches = reported && variant?.id === `var_${reported.key}_1` &&
    variant.family_id === family.id && variant.variant_version === 1 && variant.prompt_en === reported.prompt;
  return {
    topicLabel: TOPIC_DISPLAY.find(topic => topic.id === family.topic)?.labelKo ?? '기타 주제',
    taskLabel: detail && ['roleplay', 'experience'].includes(family.task_type) ? `${task} · ${detail}` : task,
    unexpected: UNEXPECTED_PREP_TOPICS.has(family.topic),
    source: evidenceMatches ? QUESTION_SOURCES[reported.source] : null,
  };
}
