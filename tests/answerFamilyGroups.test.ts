import { AnswerItem } from '../src/data/answerLearning';
import { browseAnswerFamilies, groupAnswerFamilies, topicSummaries } from '../src/data/answerFamilyGroups';

const answer = (id: string, family_id: string, title_ko: string, topic: string, prompt_en: string,
  transcript_raw: string, created_at: string): AnswerItem => ({
  id, note_id: `note-${family_id}`, family_id, title_ko, topic, prompt_en, transcript_raw, created_at,
  reading_count: 1, speaking_count: 2, answer_generation_json: '{}',
} as AnswerItem);

const items = [
  answer('a1', 'home-compare', '집의 과거와 현재 비교', 'home', 'Compare your childhood home with your current home.', 'old home', '2026-09-27'),
  answer('a2', 'home-compare', '집의 과거와 현재 비교', 'home', 'How has your home changed?', 'new home', '2026-09-26'),
  answer('a3', 'home-weekend', '집에서 보내는 주말', 'home', 'What do you do at home on weekends?', 'I read a book.', '2026-09-25'),
  answer('a4', 'travel-memory', '기억에 남는 여행', 'travel', 'Tell me about a trip.', 'We went to Spain.', '2026-09-24'),
];

test('one family card holds distinct variants and their exact answer records', () => {
  const groups = groupAnswerFamilies(items);
  expect(groups).toHaveLength(3);
  expect(groups.find(group => group.familyId === 'home-compare')?.answers.map(a => [a.id, a.prompt_en]))
    .toEqual([['a1', 'Compare your childhood home with your current home.'], ['a2', 'How has your home changed?']]);
  expect(groups.filter(group => group.topic === 'home')).toHaveLength(2);
  expect(topicSummaries(groups).find(topic => topic.topic === 'home')).toMatchObject({ answerCount: 3, readingCount: 3, speakingCount: 6 });
});

test('recent and searches return Korean family cards, including underlying variant/transcript hits', () => {
  const groups = groupAnswerFamilies(items);
  expect(browseAnswerFamilies(groups, '', null, 'recent').map(group => group.titleKo))
    .toEqual(['집의 과거와 현재 비교', '집에서 보내는 주말', '기억에 남는 여행']);
  for (const query of ['집의 과거와 현재 비교', 'childhood home', 'new home']) {
    expect(browseAnswerFamilies(groups, query, null, 'recent').map(group => group.familyId)).toEqual(['home-compare']);
  }
  expect(browseAnswerFamilies(groups, '집', 'home', 'recent').map(group => group.familyId))
    .toEqual(['home-compare', 'home-weekend']);
});

test('legacy family notes remain in their own topic without rewriting submitted answers', () => {
  const groups = groupAnswerFamilies(items, [{ id: 'old-note', family_id: 'old-family', topic: 'home',
    title_ko: '집의 구조 설명', updated_at: '2026-09-23' }]);
  expect(groups.find(group => group.familyId === 'old-family')).toMatchObject({ noteId: 'old-note', answers: [] });
  expect(groups.find(group => group.familyId === 'home-compare')?.answers).toHaveLength(2);
});
