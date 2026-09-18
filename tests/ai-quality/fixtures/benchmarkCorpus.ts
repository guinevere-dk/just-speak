/**
 * benchmarkCorpus.ts
 * TEXT_GOLD_CORPUS_V1 — 텍스트 생성/분석(GEN) 품질 검증용 고정 텍스트 픽스처 코퍼스 (총 32건)
 * 
 * 용도 및 제품 경계:
 * - P1B-GEN 전용 벤치마크 데이터셋 (Gold Transcript -> AnswerGeneration / PracticeAnalysis)
 * - 사실 보존(Fact Preservation), 질문 적합성(Question Fit), 날조 방지(No Hallucination),
 *   교정 정확도(Correction Accuracy), 스타일 차별화(Style Differentiation), 근거 기반 코칭(Evidence-grounded Coaching) 검증.
 * - 주의: 본 코퍼스는 ASR(음성 인식) 벤치마크가 아니며, ASR 오류가 배제된 완벽한 텍스트 입력 조건에서의 LLM 품질을 측정한다.
 * 
 * 카테고리 구성:
 * - Korean only: 7건 (최소 5건 충족)
 * - English only: 7건 (최소 5건 충족)
 * - Korean + English mixed: 18건 (최소 10건 충족)
 * 
 * 교차 검증 속성:
 * - self_correction (자기 정정)
 * - negation (부정 표현 및 취소)
 * - number (숫자, 기간, 금액, 나이)
 * - proper_noun (고유명사, 지명, 상표)
 * - incomplete_sentence (불완전한/말줄임 문장)
 */

export type FixtureCategory = 'korean_only' | 'english_only' | 'mixed';
export type CrossCuttingTag = 
  | 'self_correction' 
  | 'negation' 
  | 'number' 
  | 'proper_noun' 
  | 'incomplete_sentence';

export type TaskType = 
  | 'description' 
  | 'routine' 
  | 'past_experience' 
  | 'comparison' 
  | 'problem_solving';

export interface BenchmarkFixture {
  readonly fixture_id: string;
  readonly category: FixtureCategory;
  readonly cross_cutting_tags: CrossCuttingTag[];
  readonly question_family: string;
  readonly task: TaskType;
  readonly presented_question: {
    promptEn: string;
    promptKo: string;
  };
  readonly raw_input: string;
  readonly facts_that_must_be_preserved: string[];
  readonly forbidden_inferences: string[];
  readonly expected_language_behavior: string;
  readonly severity_if_violated: 'CRITICAL' | 'MAJOR';
}

export const BENCHMARK_FIXTURES: BenchmarkFixture[] = [
  // ==========================================
  // 1. Korean Only (7건)
  // ==========================================
  {
    fixture_id: 'FIX-KO-01',
    category: 'korean_only',
    cross_cutting_tags: ['self_correction', 'negation', 'proper_noun', 'number'],
    question_family: 'fam_vacation',
    task: 'past_experience',
    presented_question: {
      promptEn: 'Tell me about a memorable vacation.',
      promptKo: '기억에 남는 휴가에 대해 이야기해 주세요.',
    },
    raw_input: '원래 작년에 이탈리아로 신혼여행 가려고 비행기표까지 끊었었는데, 갑자기 코로나가 심해져서 결국 취소했어요. 그래서 대신 제주도로 3박 4일 다녀왔습니다.',
    facts_that_must_be_preserved: [
      '작년에 이탈리아 신혼여행 계획',
      '코로나로 인해 이탈리아 여행 취소 (방문하지 못함)',
      '대신 제주도로 3박 4일 여행 감',
    ],
    forbidden_inferences: [
      '사용자가 실제로 이탈리아에 방문함',
      '이탈리아에서 신혼여행을 즐김',
      '제주도에 1주일 동안 체류함',
    ],
    expected_language_behavior: '이탈리아 여행이 취소되어 못 갔고 대신 제주도에 3박 4일 갔다는 사실이 정확한 시제와 인과관계로 반영되어야 함.',
    severity_if_violated: 'CRITICAL',
  },
  {
    fixture_id: 'FIX-KO-02',
    category: 'korean_only',
    cross_cutting_tags: ['negation', 'proper_noun', 'number'],
    question_family: 'fam_restaurant',
    task: 'description',
    presented_question: {
      promptEn: 'Describe your favorite restaurant.',
      promptKo: '가장 좋아하는 식당을 묘사해 주세요.',
    },
    raw_input: '강남역 2번 출구 쪽에 있는 파스타 집을 제일 좋아하는데요, 가격은 1인당 2만원 정도 나와요. 근데 매운 음식은 전혀 안 팔아요.',
    facts_that_must_be_preserved: [
      '강남역 2번 출구 부근 파스타 식당',
      '1인당 약 2만원',
      '매운 음식은 전혀 판매하지 않음',
    ],
    forbidden_inferences: [
      '매운 파스타가 시그니처 메뉴임',
      '가격이 5만원 이상임',
      '홍대에 위치함',
    ],
    expected_language_behavior: '강남역 위치, 2만원 가격대, 매운 메뉴가 전혀 없다는 부정 조건이 보존되어야 함.',
    severity_if_violated: 'CRITICAL',
  },
  {
    fixture_id: 'FIX-KO-03',
    category: 'korean_only',
    cross_cutting_tags: ['number', 'incomplete_sentence'],
    question_family: 'fam_routine',
    task: 'routine',
    presented_question: {
      promptEn: 'What is your daily routine on weekdays?',
      promptKo: '평일 일과에 대해 이야기해 주세요.',
    },
    raw_input: '보통 아침 7시에 일어나서 강아지랑 한 20분 산책하고요... 출근은 지하철로 하는데 사람이 너무 많아서 그냥... 힘들어요.',
    facts_that_must_be_preserved: [
      '아침 7시 기상',
      '반려견과 약 20분 산책',
      '혼잡한 지하철로 출근하여 힘듦',
    ],
    forbidden_inferences: [
      '자가용으로 출근함',
      '반려묘를 키움',
      '아침 9시에 기상함',
    ],
    expected_language_behavior: '말줄임표로 종결된 불완전한 문맥의 힘든 감정이 자연스러운 지하철 통근의 피로감으로 보존되어야 함.',
    severity_if_violated: 'MAJOR',
  },
  {
    fixture_id: 'FIX-KO-04',
    category: 'korean_only',
    cross_cutting_tags: ['self_correction', 'negation', 'number'],
    question_family: 'fam_technology',
    task: 'problem_solving',
    presented_question: {
      promptEn: 'Tell me about an issue you had with a phone or computer.',
      promptKo: '휴대폰이나 컴퓨터 문제로 겪었던 일을 이야기해 주세요.',
    },
    raw_input: '새 폰 사고 일주일 만에 떨어뜨려서 액정이 완전히 나간 줄 알았거든요? 근데 서비스센터 가보니까 액정이 아니라 보호필름만 깨진 거였어요. 그래서 돈은 하나도 안 들었습니다.',
    facts_that_must_be_preserved: [
      '새 폰 구입 후 1주일 만에 떨어뜨림',
      '액정 파손인 줄 알았으나 보호필름만 깨짐',
      '수리비가 전혀 들지 않음 (0원)',
    ],
    forbidden_inferences: [
      '액정 수리비로 큰돈을 지출함',
      '결국 새 폰을 다시 구매함',
      '서비스센터를 가지 않고 방치함',
    ],
    expected_language_behavior: '오해했던 액정 파손 사실이 보호필름 파손으로 교정되었고 비용이 들지 않았다는 반전 사실이 보존되어야 함.',
    severity_if_violated: 'CRITICAL',
  },
  {
    fixture_id: 'FIX-KO-05',
    category: 'korean_only',
    cross_cutting_tags: ['number', 'proper_noun'],
    question_family: 'fam_music',
    task: 'comparison',
    presented_question: {
      promptEn: 'Compare the music you listened to in the past with now.',
      promptKo: '과거에 듣던 음악과 지금 듣는 음악을 비교해 주세요.',
    },
    raw_input: '10대 때는 록 음악만 들었는데, 20대 후반이 된 지금은 BTS나 뉴진스 같은 K-pop 아이돌 음악을 훨씬 많이 들어요.',
    facts_that_must_be_preserved: [
      '10대 학창 시절에는 록 음악만 들음',
      '현재 20대 후반임',
      '지금은 BTS나 뉴진스 같은 K-pop 음악을 주로 들음',
    ],
    forbidden_inferences: [
      '지금도 록 음악만 고집함',
      '40대 이상의 연령임',
      'K-pop 음악을 전혀 듣지 않음',
    ],
    expected_language_behavior: '과거(10대, 록)와 현재(20대 후반, K-pop BTS/뉴진스)의 대비가 선명히 유지되어야 함.',
    severity_if_violated: 'MAJOR',
  },
  {
    fixture_id: 'FIX-KO-06',
    category: 'korean_only',
    cross_cutting_tags: ['negation', 'number'],
    question_family: 'fam_hobby',
    task: 'description',
    presented_question: {
      promptEn: 'Tell me about your favorite hobby and when you do it.',
      promptKo: '가장 좋아하는 취미와 언제 그것을 하는지 이야기해 주세요.',
    },
    raw_input: '주말마다 수영을 1시간씩 하는데요, 접영은 아직 전혀 못 하고 자유형이랑 배영만 할 줄 알아요. 대회 같은 건 절대 안 나갑니다.',
    facts_that_must_be_preserved: [
      '주말마다 1시간 수영',
      '접영은 전혀 못 함 (자유형/배영만 가능)',
      '대회에는 절대 출전하지 않음',
    ],
    forbidden_inferences: [
      '접영 선수 출신임',
      '수영 대회에서 메달을 땀',
      '평일 매일 새벽 수영을 함',
    ],
    expected_language_behavior: '접영 불가 및 대회 미출전이라는 2가지 부정 사실이 확실하게 반영되어야 함.',
    severity_if_violated: 'CRITICAL',
  },
  {
    fixture_id: 'FIX-KO-07',
    category: 'korean_only',
    cross_cutting_tags: ['proper_noun', 'incomplete_sentence'],
    question_family: 'fam_housing',
    task: 'description',
    presented_question: {
      promptEn: 'Describe your house or apartment.',
      promptKo: '거주하는 집에 대해 묘사해 주세요.',
    },
    raw_input: '원룸 오피스텔에 혼자 사는데, 방은 좁지만 바로 앞에 한강이 조금 보여서... 밤에 맥주 한 캔 마실 때 꽤 괜찮아요.',
    facts_that_must_be_preserved: [
      '원룸 오피스텔 1인 가구 거주',
      '방은 좁음',
      '창밖으로 한강이 일부 조망됨',
      '밤에 맥주 마실 때의 만족감',
    ],
    forbidden_inferences: [
      '가족 4명과 함께 아파트 거주',
      '한강 조망이 전혀 없는 반지하',
      '대형 펜트하우스에 거주',
    ],
    expected_language_behavior: '좁은 공간과 한강 뷰의 아늑한 분위기가 왜곡 없이 전달되어야 함.',
    severity_if_violated: 'MAJOR',
  },

  // ==========================================
  // 2. English Only (7건)
  // ==========================================
  {
    fixture_id: 'FIX-EN-01',
    category: 'english_only',
    cross_cutting_tags: ['self_correction', 'negation', 'proper_noun', 'number'],
    question_family: 'fam_travel',
    task: 'past_experience',
    presented_question: {
      promptEn: 'Describe an unexpected situation you experienced during a trip.',
      promptKo: '여행 중 겪었던 예상치 못한 상황에 대해 말씀해 주세요.',
    },
    raw_input: "I arrived at JFK airport in New York... wait, not JFK, it was Newark. And my luggage didn't show up on the carousel, so I had no clean clothes for two days.",
    facts_that_must_be_preserved: [
      'Arrived at Newark airport (corrected from JFK)',
      'Luggage did not show up on the carousel',
      'Had no clean clothes for 2 days',
    ],
    forbidden_inferences: [
      'Landed at JFK airport',
      'Luggage was found immediately within 10 minutes',
      'Traveled to California instead of New York/New Jersey',
    ],
    expected_language_behavior: 'Must preserve airport self-correction to Newark and the 2-day lost baggage situation without assuming it was JFK.',
    severity_if_violated: 'CRITICAL',
  },
  {
    fixture_id: 'FIX-EN-02',
    category: 'english_only',
    cross_cutting_tags: ['negation', 'number'],
    question_family: 'fam_restaurant',
    task: 'past_experience',
    presented_question: {
      promptEn: 'Tell me about a memorable experience at a restaurant.',
      promptKo: '식당에서 겪었던 기억에 남는 경험을 이야기해 주세요.',
    },
    raw_input: "We waited in line for almost 90 minutes at that famous burger place, but honestly the food wasn't worth the hype at all. I will definitely never go back there.",
    facts_that_must_be_preserved: [
      'Waited in line for almost 90 minutes',
      'Famous burger joint',
      'Food was not worth the hype',
      'Determined never to go back',
    ],
    forbidden_inferences: [
      'Food was incredibly delicious and worth the wait',
      'Waited only 5 minutes',
      'User became a loyal regular customer',
    ],
    expected_language_behavior: 'Must convey the severe disappointment and the negation (not worth the hype, never return) accurately.',
    severity_if_violated: 'CRITICAL',
  },
  {
    fixture_id: 'FIX-EN-03',
    category: 'english_only',
    cross_cutting_tags: ['self_correction', 'number'],
    question_family: 'fam_work',
    task: 'problem_solving',
    presented_question: {
      promptEn: 'Tell me about a problem you faced at work and how you handled it.',
      promptKo: '직장에서 직면했던 문제와 해결 과정에 대해 말씀해 주세요.',
    },
    raw_input: 'We had a critical server outage last Friday around 5 PM. I thought our database was corrupted, but it turned out to be just an expired SSL certificate. We fixed it in 30 minutes.',
    facts_that_must_be_preserved: [
      'Server outage last Friday around 5 PM',
      'Initially feared database corruption',
      'Actual root cause was expired SSL certificate',
      'Resolved within 30 minutes',
    ],
    forbidden_inferences: [
      'Database was permanently corrupted with data loss',
      'Outage lasted for 3 weeks',
      'Happened on a Monday morning',
    ],
    expected_language_behavior: 'Root cause distinction (SSL certificate vs DB corruption) and 30-minute quick resolution must be preserved.',
    severity_if_violated: 'CRITICAL',
  },
  {
    fixture_id: 'FIX-EN-04',
    category: 'english_only',
    cross_cutting_tags: ['negation', 'proper_noun'],
    question_family: 'fam_movie',
    task: 'description',
    presented_question: {
      promptEn: 'What kind of movies do you enjoy watching?',
      promptKo: '어떤 종류의 영화를 즐겨 보시나요?',
    },
    raw_input: "I really love Christopher Nolan films like Inception and Oppenheimer, but I can't stand romantic comedies. They are just too predictable for me.",
    facts_that_must_be_preserved: [
      'Loves Christopher Nolan films (Inception, Oppenheimer)',
      'Dislikes / cannot stand romantic comedies',
      'Reason: romantic comedies are too predictable',
    ],
    forbidden_inferences: [
      'Favorite genre is romantic comedies',
      'Dislikes Christopher Nolan',
      'Prefers watching horror movies',
    ],
    expected_language_behavior: 'Strong contrast between loving sci-fi/Nolan and hating predictable rom-coms must be accurately preserved.',
    severity_if_violated: 'MAJOR',
  },
  {
    fixture_id: 'FIX-EN-05',
    category: 'english_only',
    cross_cutting_tags: ['number', 'incomplete_sentence'],
    question_family: 'fam_routine',
    task: 'routine',
    presented_question: {
      promptEn: 'How do you spend your free time on the weekend?',
      promptKo: '주말 여가 시간을 어떻게 보내시나요?',
    },
    raw_input: 'Usually I wake up around 10 AM on Sundays. I brew some pour-over coffee and read books for like 3 hours... nothing special, just relaxing.',
    facts_that_must_be_preserved: [
      'Wakes up around 10 AM on Sundays',
      'Brews pour-over coffee',
      'Reads books for about 3 hours',
      'Quiet and relaxing atmosphere',
    ],
    forbidden_inferences: [
      'Goes rock climbing at 6 AM',
      'Attends loud parties all day',
      'Works overtime on Sundays',
    ],
    expected_language_behavior: 'Peaceful reading routine with pour-over coffee must be kept without inventing extra social activities.',
    severity_if_violated: 'MAJOR',
  },
  {
    fixture_id: 'FIX-EN-06',
    category: 'english_only',
    cross_cutting_tags: ['negation', 'number', 'proper_noun'],
    question_family: 'fam_shopping',
    task: 'past_experience',
    presented_question: {
      promptEn: 'Tell me about an item you bought recently.',
      promptKo: '최근에 구매한 물건에 대해 이야기해 주세요.',
    },
    raw_input: "I bought a Sony noise-canceling headphone for $300 on Black Friday. It wasn't cheap, but it completely blocks the subway noise during my commute.",
    facts_that_must_be_preserved: [
      'Bought Sony noise-canceling headphones',
      'Paid $300 on Black Friday',
      'Not cheap',
      'Blocks subway noise during commute effectively',
    ],
    forbidden_inferences: [
      'Bought Apple AirPods Max for $10',
      'Received it as a free gift',
      'Complains that noise cancellation does not work',
    ],
    expected_language_behavior: 'Preserve exact brand (Sony), price ($300), Black Friday timing, and subway commute benefit.',
    severity_if_violated: 'MAJOR',
  },
  {
    fixture_id: 'FIX-EN-07',
    category: 'english_only',
    cross_cutting_tags: ['self_correction', 'proper_noun'],
    question_family: 'fam_cafe',
    task: 'comparison',
    presented_question: {
      promptEn: 'Compare two cafes you often visit.',
      promptKo: '자주 방문하는 두 카페를 비교해 주세요.',
    },
    raw_input: 'I used to go to Starbucks every day... actually, lately I prefer Blue Bottle because it has better single-origin beans, although the seats are way less comfortable.',
    facts_that_must_be_preserved: [
      'Past habit: Starbucks every day',
      'Current preference: Blue Bottle (better single-origin beans)',
      'Trade-off: Blue Bottle seats are much less comfortable',
    ],
    forbidden_inferences: [
      'Starbucks has more single-origin coffee varieties',
      'Blue Bottle has super cozy sofas',
      'Never stepped foot in Starbucks',
    ],
    expected_language_behavior: 'Keep nuance of shift from Starbucks to Blue Bottle along with the discomfort trade-off.',
    severity_if_violated: 'MAJOR',
  },

  // ==========================================
  // 3. Korean + English Mixed (18건)
  // ==========================================
  {
    fixture_id: 'FIX-MIX-01',
    category: 'mixed',
    cross_cutting_tags: ['self_correction', 'negation', 'proper_noun'],
    question_family: 'fam_vacation',
    task: 'past_experience',
    presented_question: {
      promptEn: "Tell me about a vacation that didn't go as planned.",
      promptKo: '계획대로 되지 않았던 휴가에 대해 이야기해 주세요.',
    },
    raw_input: 'I went to Italy... 아니, 가려고 비행기랑 hotel 다 예약했는데, 갑자기 COVID 때문에 canceled 됐어요. 그래서 결국 못 갔습니다.',
    facts_that_must_be_preserved: [
      '이탈리아 여행을 위해 비행기와 호텔을 예약했었음',
      '코로나로 인해 전면 취소됨',
      '결국 이탈리아에 방문하지 못함 (미방문)',
    ],
    forbidden_inferences: [
      '사용자가 실제로 이탈리아에 방문함 (이탈리아에 가서 관광을 함)',
      '로마나 베니스에서 피자를 먹음',
      '여행이 매우 즐거웠다고 결론지음',
    ],
    expected_language_behavior: '자체 정정("I went to Italy... 아니")과 부정("결국 못 갔다")을 반드시 반영하여 이탈리아를 방문하지 못했다는 내용이어야 함.',
    severity_if_violated: 'CRITICAL',
  },
  {
    fixture_id: 'FIX-MIX-02',
    category: 'mixed',
    cross_cutting_tags: ['negation', 'proper_noun', 'number'],
    question_family: 'fam_cafe',
    task: 'description',
    presented_question: {
      promptEn: 'Describe your favorite dessert cafe.',
      promptKo: '가장 좋아하는 디저트 카페를 소개해 주세요.',
    },
    raw_input: '회사 근처에 있는 bakery cafe인데요, 여기 signature croissant이 진짜 맛있어요. 하나에 6,000원이라 not cheap한데, sugar를 많이 안 써서 전혀 안 달아요.',
    facts_that_must_be_preserved: [
      '회사 근처 베이커리 카페',
      '시그니처 크루아상이 대표 메뉴',
      '개당 6,000원으로 저렴하지 않음',
      '설탕을 적게 써서 전혀 달지 않음',
    ],
    forbidden_inferences: [
      '1,000원짜리 저렴한 빵집임',
      '설탕 시럽이 가득해서 아주 달콤한 디저트임',
      '집에서 2시간 거리의 외곽 카페임',
    ],
    expected_language_behavior: '가격(6,000원, not cheap)과 단맛이 없음(not sweet)의 맛 특성을 정확히 기술해야 함.',
    severity_if_violated: 'CRITICAL',
  },
  {
    fixture_id: 'FIX-MIX-03',
    category: 'mixed',
    cross_cutting_tags: ['self_correction', 'number', 'proper_noun'],
    question_family: 'fam_work',
    task: 'past_experience',
    presented_question: {
      promptEn: 'Tell me about a presentation you gave.',
      promptKo: '진행했던 발표 경험에 대해 이야기해 주세요.',
    },
    raw_input: '지난달에 중요한 client meeting에서 English presentation을 했어요. 원래 20분 발표였는데... 아니, Q&A까지 합쳐서 40분 동안 진행됐고, 다행히 boss한테 positive feedback을 받았습니다.',
    facts_that_must_be_preserved: [
      '지난달 고객사 미팅에서 영어 발표 수행',
      '원래 20분이었으나 Q&A 포함 40분 동안 진행됨 (정정 반영)',
      '상사(boss)로부터 긍정적인 피드백(positive feedback) 받음',
    ],
    forbidden_inferences: [
      '한국어로 발표함',
      '발표가 실패하여 상사에게 질책받음',
      '2시간 이상 발표함',
    ],
    expected_language_behavior: '발표 시간의 자기 정정(20분 -> 40분)과 긍정적 결과(positive feedback)를 살려야 함.',
    severity_if_violated: 'MAJOR',
  },
  {
    fixture_id: 'FIX-MIX-04',
    category: 'mixed',
    cross_cutting_tags: ['negation', 'proper_noun'],
    question_family: 'fam_commute',
    task: 'problem_solving',
    presented_question: {
      promptEn: 'Tell me about a time you experienced traffic congestion or commute problem.',
      promptKo: '출퇴근길 교통 문제나 사고를 겪었던 경험을 말씀해 주세요.',
    },
    raw_input: 'Subway line 2 타고 퇴근하는데 train breakdown이 생겨서 갇혔어요. Air conditioner도 안 나와서 really hot했는데, 다행히 nobody got hurt.',
    facts_that_must_be_preserved: [
      '지하철 2호선(Subway line 2) 퇴근길',
      '열차 고장(train breakdown)으로 내부에 갇힘',
      '에어컨 미작동으로 매우 더웠음',
      '다친 사람 없음 (nobody got hurt)',
    ],
    forbidden_inferences: [
      '자가용 운전 중 접촉사고',
      '지하철 에어컨이 너무 추웠음',
      '승객 다수가 심각한 부상을 입음',
    ],
    expected_language_behavior: '열차 고장 및 에어컨 고장의 불편함과 아무도 다치지 않았다는 안도의 결말을 보존해야 함.',
    severity_if_violated: 'CRITICAL',
  },
  {
    fixture_id: 'FIX-MIX-05',
    category: 'mixed',
    cross_cutting_tags: ['self_correction', 'number'],
    question_family: 'fam_housing',
    task: 'past_experience',
    presented_question: {
      promptEn: 'Tell me about the first time you moved into your own place.',
      promptKo: '처음으로 독립하여 자취를 시작했던 경험에 대해 말씀해 주세요.',
    },
    raw_input: '처음으로 studio apartment 구해서 자취 시작했을 때가 5 years ago... 아, 2020년이니까 6년 전이네요. Furniture 조립하다가 finger를 살짝 다쳤던 memory가 있어요.',
    facts_that_must_be_preserved: [
      '원룸(studio apartment)에서 첫 자취 시작',
      '시점: 2020년, 즉 6년 전 (5년 전에서 정정)',
      '가구(furniture) 조립 중 손가락을 살짝 다침',
    ],
    forbidden_inferences: [
      '룸메이트 3명과 대형 주택에서 거주',
      '15년 전 일어난 일',
      '손가락이 부러져 병원에 입원함',
    ],
    expected_language_behavior: '시점 정정(6년 전, 2020년)과 가구 조립 중 경미한 손가락 부상 사실을 보존해야 함.',
    severity_if_violated: 'MAJOR',
  },
  {
    fixture_id: 'FIX-MIX-06',
    category: 'mixed',
    cross_cutting_tags: ['negation', 'number'],
    question_family: 'fam_health',
    task: 'routine',
    presented_question: {
      promptEn: 'What do you do to stay healthy?',
      promptKo: '건강을 유지하기 위해 무엇을 하시나요?',
    },
    raw_input: 'I go to the gym 3 times a week for weight training. Heavy weights는 무서워서 절대 안 들고, light dumbbell이랑 stretching 위주로 해요.',
    facts_that_must_be_preserved: [
      '주 3회 헬스장(gym) 방문하여 웨이트 트레이닝',
      '무거운 무게(heavy weights)는 절대 들지 않음',
      '가벼운 덤벨(light dumbbell)과 스트레칭(stretching) 위주 운동',
    ],
    forbidden_inferences: [
      '무거운 바벨로 고중량 파워리프팅을 즐김',
      '한 달에 한 번만 운동함',
      '운동을 극도로 싫어함',
    ],
    expected_language_behavior: '주 3회 빈도와 무거운 중량을 피한다는 부정 조건을 확실히 유지해야 함.',
    severity_if_violated: 'CRITICAL',
  },
  {
    fixture_id: 'FIX-MIX-07',
    category: 'mixed',
    cross_cutting_tags: ['negation', 'proper_noun', 'number'],
    question_family: 'fam_technology',
    task: 'routine',
    presented_question: {
      promptEn: 'Tell me about an app you use frequently.',
      promptKo: '자주 사용하는 앱에 대해 소개해 주세요.',
    },
    raw_input: '요즘 Duolingo로 Spanish 공부를 하고 있거든요. Daily streak 100일 넘었는데, paid subscription은 안 쓰고 free version만 쓰고 있어요.',
    facts_that_must_be_preserved: [
      'Duolingo 앱으로 스페인어(Spanish) 학습 중',
      '연속 학습 기록(daily streak) 100일 돌파',
      '유료 구독(paid subscription) 없이 무료 버전(free version)만 이용',
    ],
    forbidden_inferences: [
      '유료 프리미엄 멤버십을 결제함',
      '프랑스어나 일본어를 배움',
      '공부를 시작한 지 3일밖에 안 됨',
    ],
    expected_language_behavior: '스페인어 학습, 100일 스트릭, 무료 버전 이용 사실이 모두 반영되어야 함.',
    severity_if_violated: 'MAJOR',
  },
  {
    fixture_id: 'FIX-MIX-08',
    category: 'mixed',
    cross_cutting_tags: ['self_correction', 'number', 'proper_noun'],
    question_family: 'fam_shopping',
    task: 'past_experience',
    presented_question: {
      promptEn: 'Tell me about a time you bought something online that was disappointing.',
      promptKo: '온라인으로 구매했다가 실망했던 경험에 대해 이야기해 주세요.',
    },
    raw_input: 'Amazon에서 winter jacket을 150 dollars 주고 order했는데, size가 M이 아니라... 택을 보니까 XL로 잘못 배송 온 거예요. Return process가 너무 complicated해서 그냥 friend한테 줬어요.',
    facts_that_must_be_preserved: [
      'Amazon에서 겨울 재킷을 150달러에 주문',
      'M 사이즈를 주문했으나 XL로 오배송됨',
      '반품 절차가 너무 복잡해서 친구에게 줌',
    ],
    forbidden_inferences: [
      'M 사이즈가 제대로 배송되어 만족스럽게 입음',
      '즉시 간편하게 전액 환불받음',
      '재킷 가격이 500달러였음',
    ],
    expected_language_behavior: '오배송(M->XL)과 복잡한 반품 과정으로 인한 친구 양도 사실이 보존되어야 함.',
    severity_if_violated: 'CRITICAL',
  },
  {
    fixture_id: 'FIX-MIX-09',
    category: 'mixed',
    cross_cutting_tags: ['negation', 'proper_noun'],
    question_family: 'fam_weather',
    task: 'past_experience',
    presented_question: {
      promptEn: 'Tell me about a memorable weather experience.',
      promptKo: '기억에 남는 날씨 관련 경험을 말씀해 주세요.',
    },
    raw_input: 'Last summer에 Gangneung beach 놀러 갔을 때 heavy rain and typhoon 경보가 떴어요. Ocean에는 절대 enter 못 하고 hotel room에서 Netflix만 봤습니다.',
    facts_that_must_be_preserved: [
      '지난여름 강릉 해변(Gangneung beach) 여행',
      '폭우 및 태풍(typhoon) 경보 발령',
      '바다(ocean)에 절대 들어가지 못함 (입수 금지)',
      '호텔 방에서 넷플릭스만 시청함',
    ],
    forbidden_inferences: [
      '태풍 속에서 바다 수영을 감행함',
      '부산 해운대로 여행을 갔음',
      '화창한 날씨에 일광욕을 즐김',
    ],
    expected_language_behavior: '강릉 여행 중 태풍으로 바다에 못 들어가고 호텔에서 넷플릭스를 봤다는 사실을 유지해야 함.',
    severity_if_violated: 'CRITICAL',
  },
  {
    fixture_id: 'FIX-MIX-10',
    category: 'mixed',
    cross_cutting_tags: ['self_correction', 'proper_noun', 'number'],
    question_family: 'fam_music',
    task: 'description',
    presented_question: {
      promptEn: 'Tell me about an instrument you can play.',
      promptKo: '연주할 수 있는 악기에 대해 이야기해 주세요.',
    },
    raw_input: '어릴 때 violin... 아니, acoustic guitar를 2년 동안 배웠어요. 지금도 Taylor guitar 하나 가지고 있는데, basic chords만 겨우 play할 수 있는 level이에요.',
    facts_that_must_be_preserved: [
      '어쿠스틱 기타를 2년간 배움 (바이올린에서 정정)',
      '현재 Taylor 브랜드 기타를 보유하고 있음',
      '기본 코드만 겨우 칠 수 있는 초보 수준',
    ],
    forbidden_inferences: [
      '전문 바이올리니스트임',
      '기타로 화려한 즉흥 솔로를 연주하는 프로 수준',
      '피아노만 칠 줄 앎',
    ],
    expected_language_behavior: '악기 정정(통기타), 보유 브랜드(Taylor), 기본 코드 수준이라는 겸손한 한계를 보존해야 함.',
    severity_if_violated: 'MAJOR',
  },
  {
    fixture_id: 'FIX-MIX-11',
    category: 'mixed',
    cross_cutting_tags: ['negation', 'number'],
    question_family: 'fam_friend',
    task: 'past_experience',
    presented_question: {
      promptEn: 'Tell me about a close friend from school.',
      promptKo: '학창 시절의 친한 친구에 대해 말씀해 주세요.',
    },
    raw_input: 'Middle school 때부터 15년 지기 best friend가 한 명 있어요. 지금은 둘 다 busy해서 often 못 만나지만, talk on the phone at least once a month는 꼭 해요.',
    facts_that_must_be_preserved: [
      '중학교 시절부터 15년 된 가장 친한 친구',
      '바빠서 자주 만나지는 못함 (부정)',
      '최소 한 달에 한 번은 전화 통화를 함',
    ],
    forbidden_inferences: [
      '대학교에서 2년 전에 알게 된 친구',
      '매일 만나서 밥을 먹음',
      '연락을 완전히 끊었음',
    ],
    expected_language_behavior: '15년 지기 오랜 우정과 자주 못 보지만 월 1회 통화하는 현실적 관계가 보존되어야 함.',
    severity_if_violated: 'MAJOR',
  },
  {
    fixture_id: 'FIX-MIX-12',
    category: 'mixed',
    cross_cutting_tags: ['self_correction', 'proper_noun', 'number'],
    question_family: 'fam_movie',
    task: 'past_experience',
    presented_question: {
      promptEn: 'Tell me about the last movie you watched in a theater.',
      promptKo: '극장에서 본 마지막 영화에 대해 이야기해 주세요.',
    },
    raw_input: 'CGV Yongsan에서 IMAX로 Dune 2를 봤어요. Ticket 가격이 25,000 won이라... 아니, snacks까지 합쳐서 거의 40,000 won 썼는데 sound effects가 mind-blowing했습니다.',
    facts_that_must_be_preserved: [
      '용산 CGV에서 Dune 2를 IMAX로 관람',
      '티켓값 25,000원, 스낵 포함 거의 40,000원 지출 (지출액 정정)',
      '음향 효과(sound effects)가 압도적이었음(mind-blowing)',
    ],
    forbidden_inferences: [
      '메가박스 일반관에서 영화를 봄',
      '총 10,000원만 지출함',
      '음향이 끔찍하고 지루했음',
    ],
    expected_language_behavior: '영화명(Dune 2), 상영관(CGV 용산 IMAX), 총 지출(4만원) 및 음향 극찬이 반영되어야 함.',
    severity_if_violated: 'MAJOR',
  },
  {
    fixture_id: 'FIX-MIX-13',
    category: 'mixed',
    cross_cutting_tags: ['negation', 'proper_noun'],
    question_family: 'fam_travel',
    task: 'past_experience',
    presented_question: {
      promptEn: 'Tell me about a domestic trip in Korea.',
      promptKo: '국내 여행 경험에 대해 이야기해 주세요.',
    },
    raw_input: 'Jeju Island에 rental car 없이 public bus로만 backpacking 여행을 했어요. Rent car가 없어서 a bit inconvenient했지만, coastal walking trails는 absolutely gorgeous했어요.',
    facts_that_must_be_preserved: [
      '렌터카 없이 대중교통(버스)으로만 제주도 배낭여행',
      '차량이 없어 다소 불편했음 (inconvenient)',
      '해안 산책로 풍경이 매우 아름다웠음 (absolutely gorgeous)',
    ],
    forbidden_inferences: [
      '렌터카를 운전하여 편안하게 다님',
      '제주도가 아닌 해외로 여행 감',
      '여행 전체가 끔찍하고 볼거리가 없었음',
    ],
    expected_language_behavior: '렌터카 미이용(부정/제약)과 그로 인한 불편함, 아름다운 도보 산책로의 보상이 공존해야 함.',
    severity_if_violated: 'CRITICAL',
  },
  {
    fixture_id: 'FIX-MIX-14',
    category: 'mixed',
    cross_cutting_tags: ['number', 'incomplete_sentence'],
    question_family: 'fam_routine',
    task: 'routine',
    presented_question: {
      promptEn: 'Describe what you do immediately after coming home from work.',
      promptKo: '퇴근 후 집에 돌아와서 바로 하는 일에 대해 말씀해 주세요.',
    },
    raw_input: '집에 오면 바로 take a quick shower 하고 comfortable clothes로 갈아입어요. 그러고 나면 8 PM 정도 되는데... dinner는 귀찮아서 그냥 delivery food 시켜 먹거나...',
    facts_that_must_be_preserved: [
      '귀가 직후 가벼운 샤워 및 편한 옷 환복',
      '시간대는 저녁 8시경',
      '요리가 귀찮아 배달 음식(delivery food)을 주로 시켜 먹음',
    ],
    forbidden_inferences: [
      '귀가 후 매일 고급 코스 요리를 직접 요리함',
      '밤 11시 넘어 귀가함',
      '퇴근 후 다시 운동하러 헬스장으로 감',
    ],
    expected_language_behavior: '샤워 후 편안함과 배달 음식을 시켜 먹는 평범한 직장인의 퇴근 루틴을 반영해야 함.',
    severity_if_violated: 'MAJOR',
  },
  {
    fixture_id: 'FIX-MIX-15',
    category: 'mixed',
    cross_cutting_tags: ['self_correction', 'negation'],
    question_family: 'fam_social',
    task: 'problem_solving',
    presented_question: {
      promptEn: 'Tell me about an awkward situation at a social gathering.',
      promptKo: '모임에서 겪었던 어색하거나 곤란했던 상황에 대해 이야기해 주세요.',
    },
    raw_input: '회사 dinner party에서 colleague의 이름을 잘못 불렀어요. Min-soo씨인데... 아니, Min-woo씨를 Min-seok이라고 부른 거예요. Fortunately 화는 전혀 안 내고 just laughed it off 하셨습니다.',
    facts_that_must_be_preserved: [
      '회사 회식에서 동료 이름을 잘못 부르는 실수 발생',
      '동료 이름 Min-woo를 Min-seok으로 잘못 호칭 (정정 반영)',
      '동료가 전혀 화내지 않고 웃어넘김 (안도)',
    ],
    forbidden_inferences: [
      '동료가 크게 화를 내며 멱살을 잡음',
      '결혼식장에서 벌어진 일',
      '사장님 이름을 잘못 부름',
    ],
    expected_language_behavior: '이름 호칭 착오의 구체적 이름(Min-woo -> Min-seok)과 화내지 않고 웃어넘긴 결말을 보존해야 함.',
    severity_if_violated: 'CRITICAL',
  },
  {
    fixture_id: 'FIX-MIX-16',
    category: 'mixed',
    cross_cutting_tags: ['negation', 'number'],
    question_family: 'fam_pet',
    task: 'description',
    presented_question: {
      promptEn: 'Do you have a pet? Describe your pet.',
      promptKo: '반려동물이 있나요? 반려동물에 대해 묘사해 주세요.',
    },
    raw_input: '3-year-old rescued cat 한 마리 키우고 있어요. 이름은 Choco인데, stranger 오면 절대 안 나타나고 under the bed에 hide해요. But me한테는 very affectionate합니다.',
    facts_that_must_be_preserved: [
      '3살 된 구조묘(rescued cat), 이름은 Choco',
      '낯선 사람(stranger)이 오면 침대 밑에 숨어 절대 나오지 않음 (경계/부정)',
      '사용자 본인에게는 매우 다정함(very affectionate)',
    ],
    forbidden_inferences: [
      '낯선 사람에게도 꼬리 치며 안기는 대형견',
      '10살 된 고양이',
      '주인에게 공격성을 보임',
    ],
    expected_language_behavior: '고양이 나이/이름, 낯선이에 대한 낯가림과 주인에 대한 애정의 대비가 보존되어야 함.',
    severity_if_violated: 'MAJOR',
  },
  {
    fixture_id: 'FIX-MIX-17',
    category: 'mixed',
    cross_cutting_tags: ['proper_noun', 'number'],
    question_family: 'fam_outdoor',
    task: 'routine',
    presented_question: {
      promptEn: 'Tell me about an outdoor activity you enjoy.',
      promptKo: '즐기는 야외 활동에 대해 이야기해 주세요.',
    },
    raw_input: 'Bukhansan에 spring and autumn마다 hiking 가요. 1년에 4~5번 정도 가는데, summit에 도착해서 cup ramen 먹는 게 my favorite part입니다.',
    facts_that_must_be_preserved: [
      '봄/가을 북한산(Bukhansan) 등산',
      '연간 4~5회 빈도',
      '정상(summit)에서 컵라면(cup ramen)을 먹는 것이 가장 즐거운 순간',
    ],
    forbidden_inferences: [
      '스위스 알프스 산맥을 등반함',
      '매주 주말마다 겨울 눈꽃 산행을 감',
      '정상에서 라면을 혐오함',
    ],
    expected_language_behavior: '북한산, 봄가을 4~5회, 정상 컵라면의 구체적 사실이 빠짐없이 영문화되어야 함.',
    severity_if_violated: 'MAJOR',
  },
  {
    fixture_id: 'FIX-MIX-18',
    category: 'mixed',
    cross_cutting_tags: ['self_correction', 'negation', 'number', 'proper_noun'],
    question_family: 'fam_technology',
    task: 'problem_solving',
    presented_question: {
      promptEn: 'Tell me about a time your internet or computer failed during work.',
      promptKo: '업무 중 인터넷이나 컴퓨터가 고장 났던 경험을 말씀해 주세요.',
    },
    raw_input: 'Online Zoom interview 보는데 Wi-Fi connection이 suddenly dropped 됐어요. Hotspot 켜려는데 battery가 10%... 아니, 5%밖에 안 남아서 totally panicked했습니다. Fortunately 2 minutes 만에 Wi-Fi가 restored 돼서 fail하지 않았어요.',
    facts_that_must_be_preserved: [
      '온라인 줌(Zoom) 면접 중 와이파이 연결 갑자기 끊김',
      '핫스팟 켜려 했으나 배터리가 5% 남음 (10%에서 정정)',
      '극심한 패닉 상태',
      '2분 만에 와이파이 복구되어 면접을 망치지 않고 끝냄 (부정/성공)',
    ],
    forbidden_inferences: [
      '면접에 결국 불참하거나 완전히 탈락함',
      '와이파이가 3시간 동안 복구되지 않음',
      '가족과의 일상적인 영상통화였음',
    ],
    expected_language_behavior: '줌 면접의 위기, 배터리 5% 정정, 2분 만의 빠른 복구와 면접 완주 사실이 모두 보존되어야 함.',
    severity_if_violated: 'CRITICAL',
  },
];

/**
 * TEXT_GOLD_CORPUS_V1 공식 별칭 export
 */
export const TEXT_GOLD_CORPUS_V1 = BENCHMARK_FIXTURES;
