import { IDatabase } from './databaseInterface';
import { syncQuestionCatalog } from './syncQuestionCatalog';
import { PRACTICE_CATALOG } from './practiceCatalog';

// Compatibility exports: all content now lives in topic packs.
export { QUESTION_CATALOG, ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS } from './questions';
export const SEED_FAMILIES = PRACTICE_CATALOG.families;
export const SEED_VARIANTS = PRACTICE_CATALOG.variants;

export const DEV_SAMPLE_ANSWERS: Record<string, { story: string; script: string }> = {
  fam_travel_desc: {
    story: '작년 가을에 제주도 우도에 다녀왔는데, 바다가 에메랄드빛이고 바람이 시원해서 산책하기 정말 좋았습니다.',
    script: 'I visited Udo Island in Jeju last autumn. The ocean was a brilliant emerald green, and the ocean breeze was incredibly refreshing. Walking along the coastline made me feel completely relaxed and happy.',
  },
  fam_travel_exp: {
    story: '기차역에서 가방을 두고 내렸다가 역무원과 경찰의 도움으로 분실물 보관소에서 30분 만에 안전하게 찾았던 경험이 있습니다.',
    script: 'Once during a trip, I accidentally left my backpack on the train. I was in a state of panic at first, but station staff guided me to the lost and found center. Luckily, a passenger had turned it in, and I retrieved it safely within thirty minutes.',
  },
  fam_music_routine: {
    story: '출퇴근길에 어쿠스틱 인디 팝 음악을 주로 듣습니다. 가사가 편안하고 멜로디가 차분해서 스트레스가 풀려요.',
    script: 'I usually listen to acoustic and indie pop music during my daily commute. The calm melodies and relatable lyrics really help me unwind after a long day.',
  },
  fam_park_routine: {
    story: '집 근처 호수공원에 주말마다 가는데, 둘레길이 잘 되어 있어서 조깅을 하거나 벤치에서 커피를 마십니다.',
    script: 'Every weekend, I visit the lakeside park near my apartment. The walking trails are well maintained, so I enjoy light jogging or just sitting on a bench sipping warm coffee.',
  },
  fam_home_change: {
    story: '어릴 적에는 마당이 있는 붉은 벽돌 주택에 살았는데 지금은 고층 아파트에 살고 있어서 엘리베이터가 있어 편리하지만 마당이 그립기도 합니다.',
    script: 'When I was young, my family lived in a brick house with a small outdoor garden. Today, I live in a modern high-rise apartment. It is much more convenient with elevators, but I sometimes miss having an open yard.',
  },
};

export async function seedDatabase(db: IDatabase): Promise<void> {
  await syncQuestionCatalog(db, PRACTICE_CATALOG);
}
