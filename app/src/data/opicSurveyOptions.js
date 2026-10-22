"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BACKGROUND_GROUPS = exports.SURVEY_GROUPS = exports.SURVEY_SOURCE_URL = exports.SURVEY_INVENTORY_VERSION = void 0;
/** Internet survey inventory, not a claim to reproduce the current official test.
 * Reference: https://mansour.tistory.com/entry/opic-survery-2022 (checked 2026-10-22).
 * IDs and activity descriptions are authored here; never derive identity from display order.
 */
exports.SURVEY_INVENTORY_VERSION = 'internet-2026-10-22-v1';
exports.SURVEY_SOURCE_URL = 'https://mansour.tistory.com/entry/opic-survery-2022';
const options = (rows) => rows.map(([id, label, activity, topic]) => ({ id, label, activity, topic }));
exports.SURVEY_GROUPS = [
    { id: 'leisure', title: '여가 활동', minimum: 2, options: options([
            ['movies', '영화 감상', 'watching movies', 'movies'], ['games', '게임하기', 'playing games', 'free_time'],
            ['texting', '친구들과 문자 대화하기', 'texting friends', 'people'], ['news', '뉴스 보거나 듣기', 'watching or listening to the news', 'media'],
            ['clubs', '클럽이나 나이트 가기', 'going to clubs', 'free_time'], ['performances', '공연 관람', 'attending live performances', 'celebrations'],
            ['reality_tv', '리얼리티 쇼 시청하기', 'watching reality shows', 'media'], ['exam_courses', '시험 대비 과정 수강하기', 'taking test preparation courses', 'study'],
            ['museums', '박물관 관람', 'visiting museums', 'public_services'], ['social_posts', 'SNS에 글 쓰기', 'posting on social media', 'technology'],
            ['shopping', '쇼핑하기', 'shopping', 'shopping'], ['driving', '드라이브 즐기기', 'going for a drive', 'transportation'],
            ['parks', '공원 가기', 'visiting parks', 'park'], ['camping', '캠핑하기', 'camping', 'free_time'],
            ['television', 'TV 시청하기', 'watching television', 'media'], ['volunteering', '자원봉사하기', 'volunteering', 'people'],
            ['watching_sports', '스포츠 관람하기', 'watching sports', 'sports'], ['job_search', '구직 활동하기', 'looking for a job', 'work'],
            ['concerts', '콘서트 관람하기', 'attending concerts', 'music'], ['beaches', '해변 가기', 'visiting beaches', 'free_time'],
            ['home_improvement', '주거 개선 활동·집수리', 'working on home improvement projects', 'home'], ['bars', '술집이나 바에 가기', 'visiting bars', 'restaurants'],
            ['chess', '체스하기', 'playing chess', 'free_time'], ['cooking_shows', '요리 프로그램 시청하기', 'watching cooking shows', 'media'],
            ['billiards', '당구 치기', 'playing billiards', 'free_time'], ['cafes', '카페나 커피 전문점 가기', 'visiting cafes', 'cafes'],
        ]) },
    { id: 'hobbies', title: '취미·관심사', minimum: 1, options: options([
            ['reading_to_children', '아이에게 책 읽어주기', 'reading books to a child', 'people'], ['instruments', '악기 연주', 'playing a musical instrument', 'music'],
            ['reading', '독서하기', 'reading books', 'free_time'], ['photography', '사진 촬영하기', 'taking photographs', 'free_time'],
            ['writing', '글쓰기', 'writing for pleasure', 'free_time'], ['cooking', '요리하기', 'cooking', 'cooking'],
            ['newspapers', '신문 읽기', 'reading newspapers', 'media'], ['music', '음악 감상', 'listening to music', 'music'],
            ['pets', '반려동물 기르기', 'caring for a pet', 'free_time'], ['drawing', '그림 그리기', 'drawing or painting', 'free_time'],
            ['singing', '혼자 노래 부르거나 합창하기', 'singing alone or in a choir', 'music'], ['dancing', '춤추기', 'dancing', 'free_time'],
            ['stocks', '주식 투자하기', 'following and investing in stocks', 'free_time'], ['travel_reading', '여행 잡지나 블로그 읽기', 'reading travel magazines or blogs', 'free_time'],
        ]) },
    { id: 'exercise', title: '운동', minimum: 1, options: options([
            ['basketball', '농구', 'playing basketball', 'exercise'], ['volleyball', '배구', 'playing volleyball', 'exercise'],
            ['ice_skating', '아이스 스케이트', 'ice skating', 'exercise'], ['taekwondo', '태권도', 'practicing taekwondo', 'exercise'],
            ['gym', '헬스', 'working out at a gym', 'exercise'], ['skiing', '스키·스노보드', 'skiing or snowboarding', 'exercise'],
            ['golf', '골프', 'playing golf', 'exercise'], ['baseball', '야구·소프트볼', 'playing baseball or softball', 'exercise'],
            ['tennis', '테니스', 'playing tennis', 'exercise'], ['jogging', '조깅', 'jogging', 'exercise'],
            ['exercise_classes', '운동 수업·레슨 수강', 'taking exercise classes', 'exercise'], ['croquet', '크로켓', 'playing croquet', 'exercise'],
            ['cycling', '자전거', 'riding a bicycle', 'exercise'], ['fishing', '낚시', 'fishing', 'exercise'],
            ['soccer', '축구', 'playing soccer', 'exercise'], ['badminton', '배드민턴', 'playing badminton', 'exercise'],
            ['walking', '걷기', 'walking for exercise', 'exercise'], ['hockey', '하키', 'playing hockey', 'exercise'],
            ['swimming', '수영', 'swimming', 'exercise'], ['hiking', '하이킹·트레킹', 'hiking or trekking', 'exercise'],
            ['football', '미식축구', 'playing American football', 'exercise'], ['table_tennis', '탁구', 'playing table tennis', 'exercise'],
            ['yoga', '요가', 'practicing yoga', 'exercise'], ['no_exercise', '운동을 전혀 하지 않음', 'spending free time without exercising', 'free_time'],
        ]) },
    { id: 'vacation', title: '휴가·출장', minimum: 1, options: options([
            ['domestic_business', '국내 출장', 'a business trip within your own country', 'travel'],
            ['overseas_business', '해외 출장', 'a business trip to another country', 'travel'],
            ['domestic_travel', '국내 여행', 'a vacation trip within your own country', 'travel'],
            ['overseas_travel', '해외여행', 'a vacation trip to another country', 'travel'],
            ['staycation', '집에서 보내는 휴가', 'a vacation spent at home', 'home'],
        ]) },
];
exports.BACKGROUND_GROUPS = [
    { id: 'work', title: '현재 종사 분야', options: [
            { id: 'business', label: '사업·회사 운영' }, { id: 'remote', label: '재택근무·재택 사업' },
            { id: 'educator', label: '교사·교육자' }, { id: 'none', label: '일 경험 없음' },
        ] },
    { id: 'student', title: '현재 학생인가요?', options: [{ id: 'yes', label: '예' }, { id: 'no', label: '아니요' }] },
    { id: 'course', title: '최근 수강한 강의', options: [
            { id: 'degree', label: '학위 과정 수업' }, { id: 'language', label: '어학 수업' },
            { id: 'professional', label: '전문 기술 향상을 위한 학습' }, { id: 'long_ago', label: '수강 후 5년 이상 지남' },
        ] },
    { id: 'home', title: '거주 형태', options: [
            { id: 'alone', label: '주택이나 아파트에 혼자 거주' }, { id: 'roommates', label: '친구·룸메이트와 함께 거주' },
            { id: 'family', label: '가족·배우자·자녀와 함께 거주' }, { id: 'dormitory', label: '학교 기숙사에 거주' },
            { id: 'barracks', label: '군대 막사에 거주' },
        ] },
];
