import { REPORTED_QUESTIONS } from './questions/reported';

interface Selections {
  work: string | null; student: string | null; course: string | null; home: string | null;
  leisure: string[]; hobbies: string[]; exercise: string[]; vacation: string[];
}

// Explicit activity mappings: coarse survey topics such as free_time/exercise do
// not authorize every hobby or sport. Keep the saved answers and Family IDs intact.
const ACTIVITY_TOPICS: Readonly<Record<string, readonly string[]>> = {
  'leisure:movies': ['movies'], 'leisure:games': ['gaming'], 'leisure:texting': ['people'],
  'leisure:news': ['media'], 'leisure:shopping': ['shopping'], 'leisure:driving': ['driving'],
  'leisure:parks': ['park'], 'leisure:camping': ['camping'], 'leisure:television': ['media'],
  'leisure:volunteering': ['people'], 'leisure:watching_sports': ['sports'],
  'leisure:job_search': ['work'], 'leisure:concerts': ['music'], 'leisure:performances': ['music'],
  'leisure:beaches': ['beach'], 'leisure:home_improvement': ['home'], 'leisure:cafes': ['cafes'],
  'hobbies:instruments': ['instruments'], 'hobbies:reading': ['reading'],
  'hobbies:photography': ['photography'], 'hobbies:cooking': ['cooking'],
  'hobbies:newspapers': ['media'], 'hobbies:music': ['music'], 'hobbies:pets': ['pets'],
  'hobbies:drawing': ['art'], 'hobbies:travel_reading': ['media'],
  'exercise:cycling': ['cycling'], 'exercise:soccer': ['football'], 'exercise:badminton': ['badminton'],
  'exercise:swimming': ['swimming'], 'exercise:hiking': ['hiking'], 'exercise:table_tennis': ['table_tennis'],
  'exercise:yoga': ['yoga'], 'exercise:gym': ['exercise'], 'exercise:exercise_classes': ['exercise'],
};
const COMMON_TOPICS = new Set(['banking', 'environment', 'health', 'weather', 'geography', 'industry',
  'household', 'furniture', 'appointments', 'housing', 'public_services', 'clothing', 'restaurants', 'salon']);

/** Shared surprise preparation plus tasks tied to explicitly selected activities. */
export function reportedSurveyFamilyIds(answers: Selections): string[] {
  const selected = new Set(['leisure', 'hobbies', 'exercise', 'vacation'].flatMap(group =>
    answers[group as 'leisure' | 'hobbies' | 'exercise' | 'vacation'].map(id => `${group}:${id}`)));
  const topics = new Set([...COMMON_TOPICS, 'technology']);
  for (const id of selected) for (const topic of ACTIVITY_TOPICS[id] ?? []) topics.add(topic);
  const overseas = answers.vacation.some(id => id === 'overseas_travel' || id === 'overseas_business');
  const trip = answers.vacation.some(id => id !== 'staycation');
  const business = answers.vacation.some(id => id.endsWith('_business'));
  if (trip) { topics.add('travel'); topics.add('hotels'); }
  if (answers.home) topics.add('home');
  if (answers.vacation.includes('staycation')) topics.add('free_time');
  if (answers.work && answers.work !== 'none') topics.add('work');
  if (answers.student === 'yes' || (answers.course && answers.course !== 'long_ago') || selected.has('leisure:exam_courses')) topics.add('study');
  return REPORTED_QUESTIONS.filter(entry => {
    if (!topics.has(entry.topic)) return false;
    if (/overseas|foreign|abroad/.test(entry.key) && !overseas) return false;
    if (entry.key === 'technology_friend_phone_abroad' && !overseas) return false;
    if (entry.key === 'home_guest_invitation_family_questions' && answers.home !== 'family') return false;
    if (entry.key === 'work_cannot_business_trip_boss_call' || entry.key === 'work_flight_delay_client_meeting') return business;
    if (entry.key === 'media_travel_blogs_comparison' || entry.key === 'media_trip_social_post_letter') return selected.has('hobbies:travel_reading');
    return true;
  }).map(entry => `fam_${entry.key}`);
}
