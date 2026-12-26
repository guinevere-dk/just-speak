import type { TaskType } from '../domain/types';
import type { VocabularyItem } from './answerLearning';

export const CRAM_BOOST_PRODUCT_ID = 'verory_cram_boost_pack';
export const CRAM_BOOST_PRICE_KRW = 3900;

export interface GuideExpression {
  readonly id: string;
  readonly expression: string;
  readonly meaningKo: string;
  readonly exampleEn: string;
  readonly exampleKo: string;
  readonly tag: '쉬운 시작' | '연결 표현' | '감정 표현' | '만능 마무리' | '핵심 패턴';
}

export interface GuideStep {
  readonly label: string;
  readonly shortLabel: string;
  readonly tip: string;
  readonly expressions: readonly GuideExpression[];
}

export interface CramBoostGuide {
  readonly id: string;
  readonly taskType: TaskType;
  readonly titleKo: string;
  readonly subtitleKo: string;
  readonly freePreview: boolean;
  readonly steps: readonly [GuideStep, GuideStep, GuideStep, GuideStep];
  readonly cautionTip: string;
}

export const CRAM_BOOST_GUIDES: readonly CramBoostGuide[] = [
  {
    id: 'guide_experience',
    taskType: 'experience',
    titleKo: '과거 경험',
    subtitleKo: '기억에 남는 일 · 에피소드',
    freePreview: true,
    steps: [
      {
        label: '1. 언제·어디·누구',
        shortLabel: '도입',
        tip: '언제, 누구랑 어디에 있었는지 한 문장으로 바로 시작하세요.',
        expressions: [
          {
            id: 'exp_s1_1',
            expression: 'Last year, I went to ... with my friend.',
            meaningKo: '작년에 친구랑 ~에 갔어요',
            exampleEn: 'Last year, I went to Busan with my close friend.',
            exampleKo: '작년에 친한 친구랑 부산에 다녀왔어요.',
            tag: '쉬운 시작',
          },
          {
            id: 'exp_s1_2',
            expression: 'One day I still remember is when...',
            meaningKo: '지금도 기억나는 날은 ~했을 때예요',
            exampleEn: 'One day I still remember is when we visited that quiet beach.',
            exampleKo: '지금도 기억나는 날은 우리가 그 조용한 해변에 갔을 때예요.',
            tag: '쉬운 시작',
          },
        ],
      },
      {
        label: '2. 무슨 일이 있었는지',
        shortLabel: '사건',
        tip: '어려운 단어 없이 “거기서 무엇을 했는지” 2문장만 이어 말해요.',
        expressions: [
          {
            id: 'exp_s2_1',
            expression: 'At first, we ... and then we ...',
            meaningKo: '처음에는 ~했고, 그다음에는 ~했어요',
            exampleEn: 'At first, we walked around slowly, and then we took lots of photos.',
            exampleKo: '처음에는 천천히 걸어 다니다가 그다음엔 사진도 많이 찍었어요.',
            tag: '연결 표현',
          },
          {
            id: 'exp_s2_2',
            expression: 'The best part was that...',
            meaningKo: '제일 좋았던 점은 ~했다는 거예요',
            exampleEn: 'The best part was that we found a small cafe right by the sea.',
            exampleKo: '제일 좋았던 건 바다 바로 옆 작은 카페를 찾은 거예요.',
            tag: '핵심 패턴',
          },
        ],
      },
      {
        label: '3. 이유와 내 감정 풍부하게',
        shortLabel: '감정',
        tip: 'good 한 마디로 끝내지 말고 기쁨·놀람·안도·아쉬움·여운 중 내 감정을 1~2개 얹어 주세요.',
        expressions: [
          {
            id: 'exp_s3_1',
            expression: 'I felt so relaxed and happy because...',
            meaningKo: '~해서 마음이 정말 편하고 행복했어요',
            exampleEn: 'I felt so relaxed and happy because the air was fresh and quiet.',
            exampleKo: '공기가 맑고 조용해서 마음이 정말 편하고 행복했어요.',
            tag: '감정 표현',
          },
          {
            id: 'exp_s3_2',
            expression: 'I was really surprised by...',
            meaningKo: '~보고 정말 깜짝 놀랐어요',
            exampleEn: 'I was really surprised by how friendly everyone was there.',
            exampleKo: '거기 사람들이 다 너무 친절해서 정말 깜짝 놀랐어요.',
            tag: '감정 표현',
          },
          {
            id: 'exp_s3_3',
            expression: 'At first I felt nervous, but soon I felt relieved.',
            meaningKo: '처음엔 긴장했는데 금방 안심이 됐어요',
            exampleEn: 'At first I felt nervous, but soon I felt relieved when they smiled.',
            exampleKo: '처음엔 긴장했는데 다들 웃어줘서 금방 마음이 놓였어요.',
            tag: '감정 표현',
          },
          {
            id: 'exp_s3_4',
            expression: 'I felt a bit sad when it ended.',
            meaningKo: '끝날 때는 조금 아쉽고 서운했어요',
            exampleEn: 'We had so much fun, so I felt a bit sad when it ended.',
            exampleKo: '너무 재미있게 보내서 끝날 때는 좀 아쉬웠어요.',
            tag: '감정 표현',
          },
          {
            id: 'exp_s3_5',
            expression: 'It cheered me up a lot.',
            meaningKo: '그 일 덕분에 기분이 확 살아났어요',
            exampleEn: 'Hearing good news that evening really cheered me up a lot.',
            exampleKo: '그날 저녁 좋은 소식을 들어서 기분이 정말 확 좋아졌어요.',
            tag: '감정 표현',
          },
        ],
      },
      {
        label: '4. 지금 남는 여운으로 마무리',
        shortLabel: '마무리',
        tip: '그 경험 덕분에 다시 가고 싶거나 지금도 생각난다고 닫으세요.',
        expressions: [
          {
            id: 'exp_s4_1',
            expression: 'That is why I will never forget that day.',
            meaningKo: '그래서 그날을 평생 못 잊을 것 같아요',
            exampleEn: 'That is why I will never forget that day with my family.',
            exampleKo: '그래서 가족과 보낸 그날을 계속 잊지 못할 것 같아요.',
            tag: '만능 마무리',
          },
          {
            id: 'exp_s4_2',
            expression: 'I would love to do it again someday.',
            meaningKo: '언젠가 꼭 한 번 다시 해보고 싶어요',
            exampleEn: 'It was such a warm memory, so I would love to visit again someday.',
            exampleKo: '정말 따뜻한 기억이라 언젠가 꼭 다시 가보고 싶어요.',
            tag: '만능 마무리',
          },
        ],
      },
    ],
    cautionTip: '어려운 숙어나 속담을 억지로 끼워 넣지 마세요. “I felt surprised / relaxed / sad / cheered up” 같은 쉬운 감정 표현을 이유와 함께 붙이는 게 훨씬 높은 점수로 이어집니다.',
  },
  {
    id: 'guide_description',
    taskType: 'description',
    titleKo: '묘사',
    subtitleKo: '장소 · 사람 · 사물 설명',
    freePreview: true,
    steps: [
      {
        label: '1. 첫인상 한 줄',
        shortLabel: '첫인상',
        tip: '무엇을 설명하는지 크기·분위기 한 마디로 먼저 던져 주세요.',
        expressions: [
          {
            id: 'desc_s1_1',
            expression: 'It is a small, cozy place near...',
            meaningKo: '~ 근처에 있는 작고 아늑한 곳이에요',
            exampleEn: 'It is a small, cozy place near my subway station.',
            exampleKo: '우리 집 지하철역 근처에 있는 작고 아늑한 곳이에요.',
            tag: '쉬운 시작',
          },
          {
            id: 'desc_s1_2',
            expression: 'My favorite thing about ... is...',
            meaningKo: '~에서 제가 제일 좋아하는 부분은 ~예요',
            exampleEn: 'My favorite thing about my home is the sunny living room.',
            exampleKo: '우리 집에서 제가 제일 좋아하는 공간은 햇빛 잘 드는 거실이에요.',
            tag: '쉬운 시작',
          },
        ],
      },
      {
        label: '2. 눈에 보이는 모습',
        shortLabel: '모습',
        tip: '방이나 공원에 들어갔을 때 바로 보이는 2가지만 짚으세요.',
        expressions: [
          {
            id: 'desc_s2_1',
            expression: 'When you walk in, you can see...',
            meaningKo: '들어가면 바로 ~가 보여요',
            exampleEn: 'When you walk in, you can see a big wooden table and plants.',
            exampleKo: '들어가면 바로 큰 나무 테이블이랑 화분들이 보여요.',
            tag: '핵심 패턴',
          },
          {
            id: 'desc_s2_2',
            expression: 'There are plenty of ... around there.',
            meaningKo: '그 주변에는 ~가 정말 많아요',
            exampleEn: 'There are plenty of tall trees and benches around the park.',
            exampleKo: '공원 주변에 큰 나무들이랑 벤치가 정말 많아요.',
            tag: '핵심 패턴',
          },
        ],
      },
      {
        label: '3. 내가 거기서 하는 일 & 느낌',
        shortLabel: '느낌',
        tip: '단순 사물 나열 대신 내가 느끼는 편한 기분을 붙여 주세요.',
        expressions: [
          {
            id: 'desc_s3_1',
            expression: 'It makes me feel calm and comfortable.',
            meaningKo: '거기 있으면 마음이 차분하고 편해져요',
            exampleEn: 'Listening to soft music there makes me feel calm and comfortable.',
            exampleKo: '거기서 잔잔한 음악을 들으면 마음이 차분하고 편해져요.',
            tag: '감정 표현',
          },
          {
            id: 'desc_s3_2',
            expression: 'I usually spend time ... there.',
            meaningKo: '저는 거기서 보통 ~하면서 시간을 보내요',
            exampleEn: 'I usually spend time drinking coffee and reading books there.',
            exampleKo: '거기서 보통 커피 마시고 책 읽으면서 시간을 보내요.',
            tag: '연결 표현',
          },
        ],
      },
      {
        label: '4. 한 줄 정리',
        shortLabel: '정리',
        tip: '그래서 내가 자주 가는 소중한 곳(사람)이라고 닫으세요.',
        expressions: [
          {
            id: 'desc_s4_1',
            expression: 'That is why I really like going there.',
            meaningKo: '그래서 제가 거기 가는 걸 정말 좋아해요',
            exampleEn: 'It is close and peaceful, and that is why I really like going there.',
            exampleKo: '가깝고 평화로워서 제가 거기 가는 걸 정말 좋아해요.',
            tag: '만능 마무리',
          },
          {
            id: 'desc_s4_2',
            expression: 'I always feel welcome there.',
            meaningKo: '거기 가면 늘 반갑고 편한 기분이 들어요',
            exampleEn: 'The staff are warm, so I always feel welcome there.',
            exampleKo: '직원들이 따뜻해서 갈 때마다 늘 편하고 좋아요.',
            tag: '감정 표현',
          },
        ],
      },
    ],
    cautionTip: '침대·책상·의자를 단어만 나열하지 마세요. “내가 거기서 무슨 기분이 드는지” 한 문장만 들어가도 훨씬 자연스러워집니다.',
  },
  {
    id: 'guide_routine',
    taskType: 'routine',
    titleKo: '일상·절차',
    subtitleKo: '평소 습관 · 순서대로 말하기',
    freePreview: false,
    steps: [
      {
        label: '1. 언제·얼마나 자주',
        shortLabel: '빈도',
        tip: '주 몇 회, 무슨 요일, 몇 시쯤 하는지 현재 시제로 먼저 열어요.',
        expressions: [
          {
            id: 'rout_s1_1',
            expression: 'Usually, I ... about twice a week.',
            meaningKo: '보통 일주일에 두 번 정도 ~해요',
            exampleEn: 'Usually, I go for a walk in the park about twice a week.',
            exampleKo: '보통 일주일에 두 번 정도 공원 산책을 해요.',
            tag: '쉬운 시작',
          },
          {
            id: 'rout_s1_2',
            expression: 'After work, I like to...',
            meaningKo: '퇴근하고 나서는 ~하는 편이에요',
            exampleEn: 'After work, I like to stop by a cafe near my house.',
            exampleKo: '퇴근 후에는 집 근처 카페에 잠깐 들르는 걸 좋아해요.',
            tag: '쉬운 시작',
          },
        ],
      },
      {
        label: '2. 시작 → 중간 순서',
        shortLabel: '순서',
        tip: 'First → Next → After that 세 덩어리만 이어 주면 뼈대가 삽니다.',
        expressions: [
          {
            id: 'rout_s2_1',
            expression: 'First, I get ready by...',
            meaningKo: '먼저 ~하면서 준비를 해요',
            exampleEn: 'First, I get ready by stretching for five minutes.',
            exampleKo: '먼저 5분 동안 스트레칭하면서 준비를 해요.',
            tag: '연결 표현',
          },
          {
            id: 'rout_s2_2',
            expression: 'Once that is done, I move on to...',
            meaningKo: '그게 끝나면 다음으로 ~해요',
            exampleEn: 'Once that is done, I move on to listening to English podcasts.',
            exampleKo: '그게 끝나면 다음으로 영어 팟캐스트를 들어요.',
            tag: '연결 표현',
          },
        ],
      },
      {
        label: '3. 기분 전환 포인트',
        shortLabel: '포인트',
        tip: '이 일상을 하면 머리가 맑아지거나 스트레스가 풀린다고 말해요.',
        expressions: [
          {
            id: 'rout_s3_1',
            expression: 'It helps me clear my head.',
            meaningKo: '머리를 맑게 비우는 데 도움이 돼요',
            exampleEn: 'Walking without looking at my phone really helps me clear my head.',
            exampleKo: '폰 안 보고 걷다 보면 머리가 맑아져서 좋아요.',
            tag: '감정 표현',
          },
          {
            id: 'rout_s3_2',
            expression: 'It is a nice break from my busy day.',
            meaningKo: '바쁜 하루 중에 기분 좋은 휴식이에요',
            exampleEn: 'Drinking warm tea at night is a nice break from my busy day.',
            exampleKo: '밤에 따뜻한 차 마시는 건 바쁜 하루 중 기분 좋은 쉼표예요.',
            tag: '감정 표현',
          },
        ],
      },
      {
        label: '4. 마무리 습관',
        shortLabel: '마무리',
        tip: '활동 끝에 늘 하는 행동 하나로 자연스럽게 닫으세요.',
        expressions: [
          {
            id: 'rout_s4_1',
            expression: 'Finally, I wrap up my day by...',
            meaningKo: '마지막으로 ~하면서 하루를 마무리해요',
            exampleEn: 'Finally, I wrap up my day by writing a short note before bed.',
            exampleKo: '마지막으로 자기 전에 짧은 메모를 남기며 하루를 마무리해요.',
            tag: '만능 마무리',
          },
          {
            id: 'rout_s4_2',
            expression: 'Afterward, I feel refreshed and ready.',
            meaningKo: '그러고 나면 개운하고 기분이 좋아요',
            exampleEn: 'Afterward, I feel refreshed and ready for tomorrow.',
            exampleKo: '끝내고 나면 몸이 개운하고 내일을 준비할 힘이 생겨요.',
            tag: '만능 마무리',
          },
        ],
      },
    ],
    cautionTip: '일상 질문에서 갑자기 과거형(`went`, `did`)을 쓰면 안 돼요. “항상 ~한다”는 느낌으로 현재 시제만 지켜도 감점이 크게 줄어듭니다.',
  },
  {
    id: 'guide_comparison',
    taskType: 'comparison',
    titleKo: '비교',
    subtitleKo: '두 대상 · 예전 vs 지금 비교',
    freePreview: false,
    steps: [
      {
        label: '1. 둘의 가장 큰 차이 한 줄',
        shortLabel: '핵심차이',
        tip: 'A와 B가 크게 무엇이 다른지 첫 문장에 바로 말해 주세요.',
        expressions: [
          {
            id: 'comp_s1_1',
            expression: 'They are quite different in many ways.',
            meaningKo: '두 가지는 여러 면에서 꽤 달라요',
            exampleEn: 'Subways and buses are quite different in many ways.',
            exampleKo: '지하철과 버스는 여러 면에서 꽤 달라요.',
            tag: '쉬운 시작',
          },
          {
            id: 'comp_s1_2',
            expression: 'The biggest difference is...',
            meaningKo: '가장 큰 차이점은 ~예요',
            exampleEn: 'The biggest difference is how fast and comfortable they are.',
            exampleKo: '가장 큰 차이는 얼마나 빠르고 편한가예요.',
            tag: '쉬운 시작',
          },
        ],
      },
      {
        label: '2. 첫 번째 대상 장점·특징',
        shortLabel: '대상 A',
        tip: 'A의 좋은 점이나 특징을 2문장으로 짚어요.',
        expressions: [
          {
            id: 'comp_s2_1',
            expression: 'On the one hand, ... is much more convenient.',
            meaningKo: '한편으로는 ~가 훨씬 더 편해요',
            exampleEn: 'On the one hand, online shopping is much more convenient at night.',
            exampleKo: '한편으로 온라인 쇼핑은 밤에도 살 수 있어서 훨씬 편해요.',
            tag: '연결 표현',
          },
          {
            id: 'comp_s2_2',
            expression: 'It saves me a lot of time and effort.',
            meaningKo: '시간과 수고를 많이 아껴 줘요',
            exampleEn: 'Using delivery apps saves me a lot of time and effort.',
            exampleKo: '배달 앱을 쓰면 시간과 힘을 많이 아낄 수 있어요.',
            tag: '핵심 패턴',
          },
        ],
      },
      {
        label: '3. 반대쪽 대상과 대조',
        shortLabel: '대상 B',
        tip: 'On the other hand / Compared to 로 두 번째 대상을 가져오세요.',
        expressions: [
          {
            id: 'comp_s3_1',
            expression: 'On the other hand, ... has its own charm.',
            meaningKo: '반면에 ~도 나름의 매력이 있어요',
            exampleEn: 'On the other hand, visiting a real store has its own charm.',
            exampleKo: '반면에 오프라인 매장에 직접 가는 것도 나름의 매력이 있어요.',
            tag: '연결 표현',
          },
          {
            id: 'comp_s3_2',
            expression: 'Compared to ..., it feels more...',
            meaningKo: '~와 비교하면 훨씬 더 ~한 느낌이 들어요',
            exampleEn: 'Compared to texting, calling feels much warmer to me.',
            exampleKo: '문자와 비교하면 전화 통화가 훨씬 더 따뜻하게 느껴져요.',
            tag: '감정 표현',
          },
        ],
      },
      {
        label: '4. 내 선택과 결론',
        shortLabel: '결론',
        tip: '그래서 나는 상황에 따라 무엇을 고르는지 깔끔히 닫으세요.',
        expressions: [
          {
            id: 'comp_s4_1',
            expression: 'Both are good, so I choose based on my mood.',
            meaningKo: '둘 다 좋아서 그날 기분·상황에 따라 골라요',
            exampleEn: 'Both are great, so I choose based on how much time I have.',
            exampleKo: '둘 다 좋아서 시간이 얼마나 있느냐에 따라 골라 타요.',
            tag: '만능 마무리',
          },
          {
            id: 'comp_s4_2',
            expression: 'Overall, I still prefer ... for myself.',
            meaningKo: '전체적으로 보면 저는 역시 ~가 더 좋아요',
            exampleEn: 'Overall, I still prefer watching movies at home comfortably.',
            exampleKo: '전체적으로는 집에서 편하게 영화 보는 쪽이 더 좋아요.',
            tag: '만능 마무리',
          },
        ],
      },
    ],
    cautionTip: '한쪽만 쭉 설명하다가 시간 다 쓰면 비교 답변이 안 돼요. 반드시 3단계 연결 표현으로 반대쪽을 최소 2문장은 말해 주세요.',
  },
  {
    id: 'guide_problem_solution',
    taskType: 'problem_solution',
    titleKo: '문제 대응 경험',
    subtitleKo: '예상치 못한 문제 · 해결 과정',
    freePreview: false,
    steps: [
      {
        label: '1. 원래 하려던 일',
        shortLabel: '상황',
        tip: '평범하게 시작했던 상황을 한 문장으로 깔아 주세요.',
        expressions: [
          {
            id: 'prob_s1_1',
            expression: 'One time, I ran into a problem while...',
            meaningKo: '한 번은 ~하다가 문제가 생긴 적이 있어요',
            exampleEn: 'One time, I ran into a problem while booking a hotel online.',
            exampleKo: '한 번은 온라인으로 호텔 예약하다가 문제가 생겼어요.',
            tag: '쉬운 시작',
          },
          {
            id: 'prob_s1_2',
            expression: 'Everything seemed fine until...',
            meaningKo: '~하기 전까지는 모든 게 괜찮아 보였어요',
            exampleEn: 'Everything seemed fine until the bus did not show up.',
            exampleKo: '버스가 오지 않기 전까지는 모든 게 순조로웠어요.',
            tag: '쉬운 시작',
          },
        ],
      },
      {
        label: '2. 갑자기 생긴 문제 & 당황한 감정',
        shortLabel: '문제',
        tip: '무엇이 고장·지연됐는지, 그때 얼마나 놀라고 당황했는지 말해요.',
        expressions: [
          {
            id: 'prob_s2_1',
            expression: 'All of a sudden, ... stopped working.',
            meaningKo: '갑자기 ~가 작동을 멈춰 버렸어요',
            exampleEn: 'All of a sudden, my phone froze right before boarding.',
            exampleKo: '탑승 바로 직전에 갑자기 휴대폰이 멈춰 버렸어요.',
            tag: '연결 표현',
          },
          {
            id: 'prob_s2_2',
            expression: 'I panicked for a second because...',
            meaningKo: '~해서 순간 당황해서 어쩔 줄 몰랐어요',
            exampleEn: 'I panicked for a second because I was already running late.',
            exampleKo: '이미 늦고 있던 터라 순간 진짜 당황했어요.',
            tag: '감정 표현',
          },
        ],
      },
      {
        label: '3. 내가 취한 해결 행동',
        shortLabel: '해결',
        tip: '누구에게 물어봤는지, 어떤 차선책을 썼는지 순서대로 2문장 말해요.',
        expressions: [
          {
            id: 'prob_s3_1',
            expression: 'So I asked ... for help right away.',
            meaningKo: '그래서 바로 ~에게 도움을 요청했어요',
            exampleEn: 'So I asked a staff member nearby for help right away.',
            exampleKo: '그래서 바로 근처 직원분께 도움을 요청했어요.',
            tag: '핵심 패턴',
          },
          {
            id: 'prob_s3_2',
            expression: 'Thankfully, they helped me fix it quickly.',
            meaningKo: '다행히 그분들이 금방 해결해 주셨어요',
            exampleEn: 'Thankfully, they checked my name and printed a new ticket.',
            exampleKo: '다행히 이름을 확인하고 새 표를 바로 뽑아 주셨어요.',
            tag: '핵심 패턴',
          },
        ],
      },
      {
        label: '4. 안도감과 교훈',
        shortLabel: '교훈',
        tip: '풀렸을 때의 안도감과 그 뒤로 생긴 좋은 습관으로 닫으세요.',
        expressions: [
          {
            id: 'prob_s4_1',
            expression: 'I was so relieved when it worked out.',
            meaningKo: '잘 해결됐을 때 정말 크게 안심이 됐어요',
            exampleEn: 'I was so relieved when everything worked out just in time.',
            exampleKo: '시간에 딱 맞춰 다 해결돼서 정말 크게 안심했어요.',
            tag: '감정 표현',
          },
          {
            id: 'prob_s4_2',
            expression: 'Since then, I always double-check before leaving.',
            meaningKo: '그 뒤로는 나가기 전에 꼭 한 번 더 확인해요',
            exampleEn: 'Since then, I always double-check my reservation ahead of time.',
            exampleKo: '그 뒤로는 출발 전에 예약을 꼭 한 번 더 확인해요.',
            tag: '만능 마무리',
          },
        ],
      },
    ],
    cautionTip: '해결 결과만 말하면 너무 짧게 끝나요. “I panicked(당황했다) → I was so relieved(안도했다)” 감정 2개를 앞뒤에 넣으면 답변이 확 살아납니다.',
  },
  {
    id: 'guide_change_over_time',
    taskType: 'change_over_time',
    titleKo: '시간에 따른 변화',
    subtitleKo: '과거 모습 → 현재 변화 · 이유',
    freePreview: false,
    steps: [
      {
        label: '1. 옛날에는 어땠는지',
        shortLabel: '과거',
        tip: '`used to` 한 패턴만 써서 과거 습관이나 풍경을 열어 주세요.',
        expressions: [
          {
            id: 'chg_s1_1',
            expression: 'In the past, people used to...',
            meaningKo: '예전에는 사람들이 보통 ~하곤 했어요',
            exampleEn: 'In the past, people used to wait a long time in line for tickets.',
            exampleKo: '예전에는 사람들이 표 사려고 줄을 오래 서곤 했어요.',
            tag: '쉬운 시작',
          },
          {
            id: 'chg_s1_2',
            expression: 'Years ago, things were much slower and simpler.',
            meaningKo: '몇 년 전만 해도 훨씬 느리고 단순했어요',
            exampleEn: 'Years ago, taking a train trip took much longer than today.',
            exampleKo: '예전에는 기차 여행 한 번 가려면 지금보다 훨씬 오래 걸렸어요.',
            tag: '쉬운 시작',
          },
        ],
      },
      {
        label: '2. 요즘은 어떻게 바뀌었는지',
        shortLabel: '현재',
        tip: '`These days / Now`로 확실히 넘어오면서 현재 시제로 바꿉니다.',
        expressions: [
          {
            id: 'chg_s2_1',
            expression: 'These days, everything has become much easier.',
            meaningKo: '요즘에는 모든 게 훨씬 쉬워졌어요',
            exampleEn: 'These days, booking and paying on my phone is super easy.',
            exampleKo: '요즘엔 폰으로 예약하고 결제하는 게 정말 쉬워졌어요.',
            tag: '연결 표현',
          },
          {
            id: 'chg_s2_2',
            expression: 'Now, almost everyone uses...',
            meaningKo: '지금은 거의 모든 사람이 ~를 써요',
            exampleEn: 'Now, almost everyone uses fast trains or mobile apps.',
            exampleKo: '지금은 거의 다 빠른 열차나 모바일 앱을 이용해요.',
            tag: '핵심 패턴',
          },
        ],
      },
      {
        label: '3. 왜 바뀌었는지 이유',
        shortLabel: '이유',
        tip: '기술·생활 패턴이 달라져서 편해졌다고 이유를 1문장 붙이세요.',
        expressions: [
          {
            id: 'chg_s3_1',
            expression: 'I think this happened because technology improved.',
            meaningKo: '기술이 발전해서 이렇게 바뀐 것 같아요',
            exampleEn: 'I think this happened because mobile apps became fast and safe.',
            exampleKo: '모바일 앱이 빠르고 안전해지면서 이렇게 바뀐 것 같아요.',
            tag: '핵심 패턴',
          },
          {
            id: 'chg_s3_2',
            expression: 'Life got busier, so people want quick options.',
            meaningKo: '생활이 바빠져서 다들 빠른 걸 찾게 됐어요',
            exampleEn: 'Life got busier, so people love anything that saves time.',
            exampleKo: '다들 바빠져서 시간을 아껴 주는 걸 좋아하게 됐어요.',
            tag: '연결 표현',
          },
        ],
      },
      {
        label: '4. 변화에 대한 내 느낌',
        shortLabel: '느낌',
        tip: '편해져서 좋지만 가끔 옛날이 그리울 때도 있다는 식으로 자연스럽게 닫아요.',
        expressions: [
          {
            id: 'chg_s4_1',
            expression: 'I am happy with this change because it is so handy.',
            meaningKo: '너무 편해져서 저는 이 변화가 좋아요',
            exampleEn: 'Overall, I am really happy with this change in daily life.',
            exampleKo: '전체적으로 일상에서 이런 변화가 정말 편하고 좋아요.',
            tag: '감정 표현',
          },
          {
            id: 'chg_s4_2',
            expression: 'Still, I sometimes miss the old days a little.',
            meaningKo: '그래도 가끔은 예전 느낌이 조금 그립기도 해요',
            exampleEn: 'Apps are great, though I still sometimes miss paper tickets.',
            exampleKo: '앱도 좋지만 가끔은 예전 종이 티켓 감성이 살짝 그리워요.',
            tag: '만능 마무리',
          },
        ],
      },
    ],
    cautionTip: '예전 얘기(`used to`)와 요즘 얘기(`These days`) 시제가 섞이지 않게 조심하세요! “요즘”으로 넘어올 때 현재 시제로 꼭 전환해야 합니다.',
  },
  {
    id: 'guide_preference_reason',
    taskType: 'preference_reason',
    titleKo: '선호·이유',
    subtitleKo: '제일 좋아하는 것 · 이유 말하기',
    freePreview: false,
    steps: [
      {
        label: '1. 내가 제일 좋아하는 것 바로 말하기',
        shortLabel: '최애',
        tip: '뜸 들이지 말고 첫 문장에서 최애 1가지를 시원하게 고르세요.',
        expressions: [
          {
            id: 'pref_s1_1',
            expression: 'Out of all ..., I like ... the best.',
            meaningKo: '여러 ~ 중에서 저는 ~가 제일 좋아요',
            exampleEn: 'Out of all seasons, I like autumn the best.',
            exampleKo: '여러 계절 중에서 저는 가을이 제일 좋아요.',
            tag: '쉬운 시작',
          },
          {
            id: 'pref_s1_2',
            expression: 'My all-time favorite is...',
            meaningKo: '제가 언제나 제일 좋아하는 건 ~예요',
            exampleEn: 'My all-time favorite food is warm soup on rainy days.',
            exampleKo: '제가 제일 좋아하는 음식은 비 오는 날 따뜻한 국물 요리예요.',
            tag: '쉬운 시작',
          },
        ],
      },
      {
        label: '2. 좋아하는 이유 2가지',
        shortLabel: '이유',
        tip: 'First of all / Also 로 이유를 2개만 나누어 말하면 분량이 쉽게 찹니다.',
        expressions: [
          {
            id: 'pref_s2_1',
            expression: 'First of all, I love it because...',
            meaningKo: '무엇보다 ~하기 때문에 정말 좋아요',
            exampleEn: 'First of all, I love it because the weather feels cool and fresh.',
            exampleKo: '무엇보다 날씨가 선선하고 상쾌해서 정말 좋아요.',
            tag: '연결 표현',
          },
          {
            id: 'pref_s2_2',
            expression: 'Also, it gives me energy right away.',
            meaningKo: '게다가 금방 기운이 나고 즐거워져요',
            exampleEn: 'Also, listening to upbeat music gives me energy right away.',
            exampleKo: '또 신나는 노래를 들으면 바로 기운이 나서 좋아요.',
            tag: '감정 표현',
          },
        ],
      },
      {
        label: '3. 평소 즐기는 모습 한 장면',
        shortLabel: '장면',
        tip: '언제 주로 찾는지 내 생활 속 장면을 한 문장 덧붙이세요.',
        expressions: [
          {
            id: 'pref_s3_1',
            expression: 'Whenever I feel tired, I turn to...',
            meaningKo: '피곤하거나 지칠 때마다 저는 ~를 찾아요',
            exampleEn: 'Whenever I feel tired, I turn to a quiet walk outside.',
            exampleKo: '피곤할 때마다 밖에서 조용히 산책하는 걸 찾아요.',
            tag: '핵심 패턴',
          },
          {
            id: 'pref_s3_2',
            expression: 'I never get tired of...',
            meaningKo: '~는 아무리 해도 전혀 질리지 않아요',
            exampleEn: 'I can watch comedy movies again and I never get tired of them.',
            exampleKo: '코미디 영화는 여러 번 봐도 전혀 질리지가 않아요.',
            tag: '감정 표현',
          },
        ],
      },
      {
        label: '4. 내 취향 한 줄 정리',
        shortLabel: '정리',
        tip: '내 성격이나 기분과 잘 맞는다고 닫아 주세요.',
        expressions: [
          {
            id: 'pref_s4_1',
            expression: 'It just fits my style perfectly.',
            meaningKo: '그냥 제 스타일이랑 딱 맞아요',
            exampleEn: 'It is simple and cozy, so it just fits my style perfectly.',
            exampleKo: '단순하고 포근해서 제 스타일이랑 딱 맞아요.',
            tag: '만능 마무리',
          },
          {
            id: 'pref_s4_2',
            expression: 'Nothing makes me happier than...',
            meaningKo: '~할 때만큼 행복한 순간이 없어요',
            exampleEn: 'Honestly, nothing makes me happier than sharing dinner with friends.',
            exampleKo: '솔직히 친구들이랑 저녁 같이 먹을 때가 제일 행복해요.',
            tag: '감정 표현',
          },
        ],
      },
    ],
    cautionTip: '이유를 “good, nice, fun” 하나로 끝내지 마세요. “그래서 내 기분이 어떻게 좋아지는지” 한 문장만 더 붙이면 완성도가 달라집니다.',
  },
  {
    id: 'guide_roleplay',
    taskType: 'roleplay',
    titleKo: '롤플레이',
    subtitleKo: '질문하기 · 대안 찾기 · 정중한 요청',
    freePreview: false,
    steps: [
      {
        label: '1. 인사하고 용건 바로 꺼내기',
        shortLabel: '인사',
        tip: '설명하지 말고 상대방에게 바로 말 걸듯 인사하고 시작하세요.',
        expressions: [
          {
            id: 'rp_s1_1',
            expression: 'Hi there, I am calling to ask about...',
            meaningKo: '안녕하세요, ~에 대해 여쭤보려고 전화했어요',
            exampleEn: 'Hi there, I am calling to ask about your weekend yoga class.',
            exampleKo: '안녕하세요, 주말 요가 수업에 대해 여쭤보려고 전화했어요.',
            tag: '쉬운 시작',
          },
          {
            id: 'rp_s1_2',
            expression: 'Hey, I have a quick favor to ask.',
            meaningKo: '있잖아, 잠깐 부탁할 게 하나 있어서 연락했어',
            exampleEn: 'Hey, I am so sorry, but I have a quick favor to ask.',
            exampleKo: '미안한데, 급히 부탁할 게 하나 있어서 연락했어.',
            tag: '쉬운 시작',
          },
        ],
      },
      {
        label: '2. 궁금한 점 2~3개 직접 묻기',
        shortLabel: '질문',
        tip: '시간·가격·위치·조건 등 쉬운 의문문 3개만 똑똑하게 물어보세요.',
        expressions: [
          {
            id: 'rp_s2_1',
            expression: 'First, how much does it cost and what time does it start?',
            meaningKo: '먼저 비용이 얼마이고 몇 시에 시작하나요?',
            exampleEn: 'First, how much is the ticket and what time does the tour start?',
            exampleKo: '먼저 티켓 가격이 얼마이고 투어가 몇 시에 시작하나요?',
            tag: '핵심 패턴',
          },
          {
            id: 'rp_s2_2',
            expression: 'Do I need to bring anything or book in advance?',
            meaningKo: '따로 챙겨갈 게 있나요, 아니면 미리 예약해야 하나요?',
            exampleEn: 'Also, do I need to bring my own mat or book in advance?',
            exampleKo: '그리고 개인 매트를 챙겨가야 하나요, 미리 예약해야 하나요?',
            tag: '핵심 패턴',
          },
        ],
      },
      {
        label: '3. 문제 알리고 대안 제안하기',
        shortLabel: '대안',
        tip: '상황 해결 롤플레이라면 “대신 다른 방법 있을까요?”를 꼭 물어요.',
        expressions: [
          {
            id: 'rp_s3_1',
            expression: 'Is there any way I can change it to...?',
            meaningKo: '혹시 ~로 변경할 수 있는 방법이 있을까요?',
            exampleEn: 'Is there any way I can change my reservation to tomorrow?',
            exampleKo: '혹시 예약을 내일로 바꿀 수 있는 방법이 있을까요?',
            tag: '연결 표현',
          },
          {
            id: 'rp_s3_2',
            expression: 'Could you recommend another option for me?',
            meaningKo: '다른 대안을 하나 추천해 주실 수 있을까요?',
            exampleEn: 'If that show is sold out, could you recommend another time?',
            exampleKo: '그 공연이 매진이면 다른 시간대를 추천해 주실 수 있나요?',
            tag: '핵심 패턴',
          },
        ],
      },
      {
        label: '4. 감사 인사로 통화 마무리',
        shortLabel: '마무리',
        tip: '고맙다는 말 + 다시 연락 달라는 인사로 자연스럽게 끊으세요.',
        expressions: [
          {
            id: 'rp_s4_1',
            expression: 'Thank you so much for your help!',
            meaningKo: '도와주셔서 정말 감사합니다!',
            exampleEn: 'Thank you so much for your help. I really appreciate it!',
            exampleKo: '도와주셔서 정말 감사해요. 정말 큰 도움이 됐어요!',
            tag: '만능 마무리',
          },
          {
            id: 'rp_s4_2',
            expression: 'Please call me back when you get a chance.',
            meaningKo: '확인되시면 편하실 때 다시 연락 부탁드려요',
            exampleEn: 'Let me know when you check it, and call me back anytime.',
            exampleKo: '확인해 보시고 언제든 다시 연락 주세요.',
            tag: '만능 마무리',
          },
        ],
      },
    ],
    cautionTip: '“I would call the hotel and ask...”처럼 혼자 해설하면 안 돼요! 실제로 상대방과 대화하듯 “Hi / You / Please”를 바로 쓰세요.',
  },
  {
    id: 'guide_opinion',
    taskType: 'opinion',
    titleKo: '의견·이슈',
    subtitleKo: '내 생각 · 이유 2가지 · 현실적 마무리',
    freePreview: false,
    steps: [
      {
        label: '1. 내 생각 먼저 밝히기',
        shortLabel: '내 생각',
        tip: '좋다/중요하다/걱정된다 중 내 입장을 쉬운 말로 먼저 던지세요.',
        expressions: [
          {
            id: 'op_s1_1',
            expression: 'In my opinion, ... is really important today.',
            meaningKo: '제 생각엔 요즘 ~가 정말 중요한 것 같아요',
            exampleEn: 'In my opinion, protecting our environment is really important today.',
            exampleKo: '제 생각엔 요즘 환경을 지키는 게 정말 중요한 것 같아요.',
            tag: '쉬운 시작',
          },
          {
            id: 'op_s1_2',
            expression: 'I think there are both good and bad sides to...',
            meaningKo: '~에는 좋은 점과 아쉬운 점이 같이 있는 것 같아요',
            exampleEn: 'I think there are both good and bad sides to using new tech.',
            exampleKo: '새 기술을 쓰는 데는 좋은 점과 아쉬운 점이 같이 있는 것 같아요.',
            tag: '쉬운 시작',
          },
        ],
      },
      {
        label: '2. 이유와 쉬운 예시 하나',
        shortLabel: '이유',
        tip: '거창한 뉴스보다 “내 주변에서 흔히 보는 예” 하나가 훨씬 쉬워요.',
        expressions: [
          {
            id: 'op_s2_1',
            expression: 'For example, around my neighborhood...',
            meaningKo: '예를 들어 우리 동네만 봐도...',
            exampleEn: 'For example, around my neighborhood, many people bring their own cups.',
            exampleKo: '예를 들어 우리 동네만 봐도 개인 컵을 챙겨 다니는 분이 많아요.',
            tag: '연결 표현',
          },
          {
            id: 'op_s2_2',
            expression: 'It makes everyday life much safer and easier.',
            meaningKo: '일상생활을 훨씬 안전하고 편하게 만들어 줘요',
            exampleEn: 'Better streetlights make walking at night much safer for everyone.',
            exampleKo: '가로등이 밝아지면 밤에 걷는 게 모두에게 훨씬 안전해져요.',
            tag: '핵심 패턴',
          },
        ],
      },
      {
        label: '3. 현실적인 걱정 한 마디',
        shortLabel: '우려',
        tip: '비용이나 불편함이 있을 수 있다고 살짝 짚어 주면 설득력이 올라가요.',
        expressions: [
          {
            id: 'op_s3_1',
            expression: 'At the same time, I worry a little about...',
            meaningKo: '동시에 ~에 대해서는 조금 걱정도 돼요',
            exampleEn: 'At the same time, I worry a little about privacy and high costs.',
            exampleKo: '동시에 개인정보나 비용 부담은 조금 걱정되기도 해요.',
            tag: '감정 표현',
          },
          {
            id: 'op_s3_2',
            expression: 'It takes time for everyone to get used to it.',
            meaningKo: '모두가 익숙해지려면 시간이 좀 필요해요',
            exampleEn: 'New rules can feel inconvenient at first, and it takes time.',
            exampleKo: '새 규칙은 처음엔 불편할 수 있어서 익숙해질 시간이 필요해요.',
            tag: '연결 표현',
          },
        ],
      },
      {
        label: '4. 작은 바람으로 마무리',
        shortLabel: '바람',
        tip: '우리가 작은 것부터 같이 해보면 좋겠다고 부드럽게 닫으세요.',
        expressions: [
          {
            id: 'op_s4_1',
            expression: 'So I hope we can start with small steps.',
            meaningKo: '그래서 작은 것부터 차근차근 시작하면 좋겠어요',
            exampleEn: 'So I hope everyone starts with small, easy steps in daily life.',
            exampleKo: '그래서 누구나 일상에서 쉬운 작은 실천부터 시작하면 좋겠어요.',
            tag: '만능 마무리',
          },
          {
            id: 'op_s4_2',
            expression: 'That way, things will get better little by little.',
            meaningKo: '그러면 조금씩 더 좋아질 거라고 생각해요',
            exampleEn: 'That way, our community will become cleaner little by little.',
            exampleKo: '그렇게 하다 보면 우리 동네가 조금씩 더 쾌적해질 거예요.',
            tag: '만능 마무리',
          },
        ],
      },
    ],
    cautionTip: '어려운 시사 단어가 생각 안 나서 멈추면 오히려 감점돼요. 내 동네·내 직장·내 일상 예시로 쉽게 풀어도 충분합니다.',
  },
];

export function allGuideExpressions(guide: CramBoostGuide): GuideExpression[] {
  return guide.steps.flatMap(step => step.expressions);
}

export function findGuideExpression(expressionId: string): { guide: CramBoostGuide; expr: GuideExpression } | null {
  for (const guide of CRAM_BOOST_GUIDES) {
    for (const step of guide.steps) {
      const expr = step.expressions.find(e => e.id === expressionId);
      if (expr) return { guide, expr };
    }
  }
  return null;
}

export function guideExpressionToVocabularyItem(guide: CramBoostGuide, expr: GuideExpression): VocabularyItem {
  const expression = expr.expression.trim();
  const meaning = expr.meaningKo.trim();
  return {
    key: JSON.stringify([expression.toLocaleLowerCase(), meaning]),
    expression,
    meaning,
    sources: [{
      recordId: `guide:${expr.id}`,
      noteId: `guide:${guide.id}`,
      topic: 'guide',
      question: `${guide.titleKo} 벼락치기 (${expr.tag})`,
      date: '2026-12-06',
      example: expr.exampleEn,
      exampleKo: expr.exampleKo,
      mock: false,
      source_group: 'answer',
    }],
  };
}
