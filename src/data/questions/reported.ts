import { QuestionCatalog } from '../../domain/questionCatalog';
import { TaskType } from '../../domain/types';
import type { QuestionSourceId } from './sources';
import { defineReviewedPack } from './pack';
import { REPORTED_BATCH_TWO } from './reportedBatchTwo';
import { REPORTED_BATCH_THREE } from './reportedBatchThree';
import { REPORTED_BATCH_FOUR } from './reportedBatchFour';
import { REPORTED_BATCH_FIVE } from './reportedBatchFive';

export interface ReportedQuestion {
  /** Explicit, stable authoring key; never a title or an array position. */
  key: string;
  topic: string;
  title: string;
  type: TaskType;
  detail: string;
  source: QuestionSourceId;
  evidence: string;
  prompt: string;
  meaning: string;
  steps: readonly [readonly [string, string], readonly [string, string], readonly [string, string]];
}

// One original practice prompt per distinct answer task. No bulk synonym expansion.
// Source evidence concerns the recalled task, not the English wording or an official test ID.
export const REPORTED_QUESTIONS: readonly ReportedQuestion[] = [
  { key: 'hotels_country_description', topic: 'hotels', title: '우리나라 호텔의 모습', type: 'description', detail: '장소 묘사', source: 'evening_2025', evidence: '두 번째 시험: 호텔 설명',
    prompt: 'What are hotels in your country generally like? Describe their rooms and facilities.',
    meaning: '우리나라 호텔은 대체로 어떤 모습인가요? 객실과 시설을 설명해 주세요.',
    steps: [['호텔 떠올리기', '알고 있는 호텔의 규모는 어떤가요?'], ['객실', '방 안에는 무엇이 있나요?'], ['시설', '객실 밖에는 어떤 시설이 있나요?']] },
  { key: 'hotels_stay_routine', topic: 'hotels', title: '호텔에 머무는 동안의 일과', type: 'routine', detail: '일과·절차', source: 'evening_2025', evidence: '두 번째 시험: 호텔 루틴',
    prompt: 'Walk me through what you usually do during a hotel stay, from arrival until departure.',
    meaning: '호텔에 도착해서 떠날 때까지 보통 무엇을 하는지 순서대로 이야기해 주세요.',
    steps: [['도착', '체크인하고 처음 무엇을 하나요?'], ['머무는 동안', '방이나 공용 공간에서 어떻게 시간을 보내나요?'], ['떠나기', '체크아웃하기 전에 무엇을 하나요?']] },
  { key: 'hotels_stay_memory', topic: 'hotels', title: '호텔에서 있었던 특별한 일', type: 'experience', detail: '기억에 남는 경험', source: 'evening_2025', evidence: '두 번째 시험: 호텔 과거 경험',
    prompt: 'Recall a memorable incident during a hotel stay. Explain the situation, what happened, and how the stay ended.',
    meaning: '호텔에 머물 때 있었던 기억에 남는 일을 떠올려 주세요. 상황과 사건, 마무리를 설명해 주세요.',
    steps: [['언제·어디서', '어떤 이유로 그 호텔에 머물렀나요?'], ['벌어진 일', '평소와 달랐던 일은 무엇인가요?'], ['마무리', '그 일 이후 숙박은 어떻게 끝났나요?']] },
  { key: 'environment_country_recycling', topic: 'environment', title: '우리나라의 재활용 방식', type: 'description', detail: '제도·환경 묘사', source: 'evening_2025', evidence: '첫 번째 시험: 나라의 재활용 설명',
    prompt: 'Explain how recycling is organized where you live. What is collected, and how is collection arranged?',
    meaning: '사는 곳의 재활용 체계를 설명해 주세요. 무엇을 수거하고, 수거는 어떻게 이루어지나요?',
    steps: [['지역 기준', '우리 동네를 기준으로 떠올려 볼까요?'], ['수거 품목', '어떤 종류의 물건을 따로 모으나요?'], ['수거 방식', '어디에 내놓고 누가 가져가나요?']] },
  { key: 'banking_account_inquiry', topic: 'banking', title: '계좌 개설에 관해 질문하기', type: 'roleplay', detail: '질문하기', source: 'dahyeda_2023', evidence: '은행에서 새 계좌를 만드는 상황',
    prompt: 'You want to open a bank account. Speak to an employee and ask three questions about opening and using it.',
    meaning: '은행 계좌를 만들려고 합니다. 직원에게 개설과 이용에 관한 질문 세 가지를 직접 해보세요.',
    steps: [['상황 말하기', '어떤 목적으로 계좌가 필요한가요?'], ['질문 세 가지', '준비물·이용 방법 등 서로 다른 내용을 물어보세요.'], ['확인', '필요한 정보를 확인하며 말을 마쳐보세요.']] },
  { key: 'banking_card_not_working', topic: 'banking', title: '새 카드의 이용 문제 문의하기', type: 'roleplay', detail: '문제 해결', source: 'dahyeda_2023', evidence: '새 카드가 작동하지 않아 문의하는 상황',
    prompt: 'Your new bank card will not work at a store. Call the bank, describe the failure, and ask how to resolve it.',
    meaning: '새 은행 카드가 상점에서 작동하지 않습니다. 은행에 전화해 문제를 설명하고 해결 방법을 물어보세요.',
    steps: [['이용 상황', '어디에서 무엇을 하려던 중이었나요?'], ['문제 설명', '카드를 사용할 때 무슨 일이 일어났나요?'], ['도움 요청', '직원에게 어떤 확인과 도움을 요청할까요?']] },
  { key: 'shopping_grocery_discovery', topic: 'shopping', title: '식료품점에서 낯선 물건을 발견한 경험', type: 'experience', detail: '뜻밖의 경험', source: 'dahyeda_2023', evidence: '식료품점에서 신기한 물건을 발견한 경험',
    prompt: 'Tell me about discovering an unfamiliar item while grocery shopping. What caught your attention, and what did you do?',
    meaning: '식료품을 사다가 낯선 물건을 발견했던 일을 이야기해 주세요. 무엇이 눈길을 끌었고 어떻게 했나요?',
    steps: [['발견', '무엇을 사러 어느 가게에 갔나요?'], ['특이한 점', '그 물건의 어떤 점이 낯설었나요?'], ['내 행동', '살펴보거나 물어본 뒤 어떻게 했나요?']] },
  { key: 'music_genres_comparison', topic: 'music', title: '서로 다른 음악 장르 비교', type: 'comparison', detail: '대상 비교', source: 'dahyeda_2023', evidence: '다른 장르의 노래 비교',
    prompt: 'Choose two music genres you know. Compare their sound and the mood each creates.',
    meaning: '알고 있는 음악 장르 두 가지를 골라 소리의 특징과 각각 주는 느낌을 비교해 주세요.',
    steps: [['두 장르', '어떤 음악 두 가지를 비교할까요?'], ['같은 기준', '리듬이나 악기처럼 같은 기준으로 비교해 보세요.'], ['분위기', '각각 들을 때 어떤 기분이 드나요?']] },
  { key: 'cycling_favorite_route', topic: 'cycling', title: '자전거 타기 좋아하는 장소', type: 'description', detail: '장소 묘사', source: 'flower_2024', evidence: '자전거 타기 좋아하는 장소',
    prompt: 'Describe a place you enjoy cycling. What is the route like, and what can you see along it?',
    meaning: '자전거 타기 좋아하는 장소를 묘사해 주세요. 길은 어떻고 주변에는 무엇이 보이나요?',
    steps: [['장소', '어디에 있는 길인가요?'], ['길의 모습', '넓이와 경사, 바닥은 어떤가요?'], ['주변 풍경', '달리는 동안 어떤 풍경이 보이나요?']] },
  { key: 'cycling_ride_routine', topic: 'cycling', title: '자전거를 타는 평소 과정', type: 'routine', detail: '일과·절차', source: 'flower_2024', evidence: '자전거를 타는 동안 하는 일',
    prompt: 'Describe your usual bike ride. How do you prepare, spend time riding, and finish?',
    meaning: '평소 자전거 타는 과정을 설명해 주세요. 어떻게 준비하고, 타는 동안 무엇을 하며, 어떻게 마치나요?',
    steps: [['준비', '출발하기 전 무엇을 챙기나요?'], ['타는 동안', '어떤 속도로 가고 중간에는 무엇을 하나요?'], ['마치기', '돌아와서는 무엇을 하나요?']] },
  { key: 'cycling_first_interest', topic: 'cycling', title: '자전거에 처음 관심을 가진 계기', type: 'experience', detail: '처음·계기', source: 'flower_2024', evidence: '자전거에 관심을 가지게 된 시기',
    prompt: 'How did you first become interested in cycling? Describe what started that interest and what you tried afterward.',
    meaning: '자전거에 처음 어떻게 관심을 갖게 되었나요? 계기가 된 일과 그 후 시도한 것을 설명해 주세요.',
    steps: [['시작 시점', '언제쯤 관심이 생겼나요?'], ['계기', '어떤 사람이나 일이 영향을 주었나요?'], ['첫 행동', '관심을 가진 뒤 무엇을 해봤나요?']] },
  { key: 'home_missing_relative_key', topic: 'home', title: '친척 집 열쇠를 찾지 못한 상황', type: 'roleplay', detail: '문제 해결', source: 'flower_2024', evidence: '친척 집에 도착했지만 열쇠가 없는 상황',
    prompt: 'You agreed to check on a relative’s empty home, but cannot find the key. Phone your relative and discuss two ways to get inside.',
    meaning: '친척이 비운 집을 살펴주기로 했는데 열쇠가 없습니다. 친척에게 전화해 들어갈 방법 두 가지를 상의해 보세요.',
    steps: [['상황', '어디에 도착했고 무엇이 없나요?'], ['대안 두 가지', '들어갈 수 있는 서로 다른 방법을 제안해 보세요.'], ['의견 확인', '친척에게 어느 방법이 가능한지 물어보세요.']] },
  { key: 'household_shared_chores', topic: 'household', title: '함께 사는 사람들의 집안일 분담', type: 'routine', detail: '일과·역할', source: 'englishexam_2022', evidence: '자신과 다른 가족이 맡는 집안일',
    prompt: 'How are chores shared in your household? Describe your responsibilities and what the other people usually do.',
    meaning: '함께 사는 사람들은 집안일을 어떻게 나누나요? 본인과 다른 사람들이 보통 맡는 일을 설명해 주세요.',
    steps: [['사는 사람', '지금 또는 함께 살았던 가정을 떠올려 보세요.'], ['내 역할', '나는 어떤 일을 얼마나 자주 하나요?'], ['다른 사람', '다른 사람은 어떤 일을 맡나요?']] },
  { key: 'household_childhood_chores', topic: 'household', title: '어릴 때 맡았던 집안일', type: 'experience', detail: '어린 시절 경험', source: 'englishexam_2022', evidence: '어렸을 때 했던 집안일',
    prompt: 'What chores did you help with as a child? Recall how you learned one and how you felt about doing it.',
    meaning: '어릴 때 어떤 집안일을 도왔나요? 한 가지를 어떻게 배웠는지, 할 때 기분은 어땠는지 떠올려 주세요.',
    steps: [['그때의 일', '어느 나이에 어떤 일을 도왔나요?'], ['배운 과정', '누가 어떻게 알려주었나요?'], ['느낌', '그 일을 할 때 어떤 기분이었나요?']] },
  { key: 'household_unfinished_chore', topic: 'household', title: '집안일을 마치지 못했던 일', type: 'problem_solution', detail: '문제 대응 경험', source: 'englishexam_2022', evidence: '집안일을 못해 일어난 일',
    prompt: 'Recall a time you could not finish a household chore. What prevented you, what happened, and how did you respond?',
    meaning: '집안일을 끝내지 못했던 일을 떠올려 주세요. 이유와 그로 인해 생긴 일, 대응을 설명해 주세요.',
    steps: [['맡은 일', '어떤 일을 해야 했나요?'], ['생긴 문제', '왜 끝내지 못했고 어떤 일이 생겼나요?'], ['대응', '그 뒤에 어떻게 처리했나요?']] },
  { key: 'clothing_country_styles', topic: 'clothing', title: '우리나라 사람들의 평소 옷차림', type: 'description', detail: '문화·생활 묘사', source: 'daebal_2024', evidence: '2023년 12월: 나라의 옷차림',
    prompt: 'Describe everyday clothing in your country. How does what people wear vary between work and leisure?',
    meaning: '우리나라의 일상적인 옷차림을 설명해 주세요. 일할 때와 여가를 보낼 때 어떤 차이가 있나요?',
    steps: [['전체 모습', '거리에서 자주 보이는 옷차림은 무엇인가요?'], ['일할 때', '직장이나 학교에서는 무엇을 입나요?'], ['여가', '쉬는 날에는 어떤 모습이 달라지나요?']] },
  { key: 'housing_rental_questions', topic: 'housing', title: '집을 구하며 중개인에게 질문하기', type: 'roleplay', detail: '질문하기', source: 'daebal_2024', evidence: '2024년 2월: 새집을 구하는 상황',
    prompt: 'You are looking for a place to rent. Ask an agent three questions that would help you decide whether to visit a property.',
    meaning: '살 집을 빌리려고 합니다. 집을 보러 갈지 결정할 수 있도록 중개인에게 질문 세 가지를 해보세요.',
    steps: [['찾는 집', '어떤 집을 찾고 있는지 말해보세요.'], ['질문 세 가지', '비용·위치·조건 등 궁금한 내용을 나눠 물어보세요.'], ['다음 단계', '방문 가능 여부도 확인하며 마쳐보세요.']] },
  { key: 'housing_broken_window_call', topic: 'housing', title: '깨진 창문 수리 상의하기', type: 'roleplay', detail: '문제 해결', source: 'daebal_2024', evidence: '2024년 2월: 이사할 집의 창문 수리',
    prompt: 'A window in the home you are moving into is broken. Call a repair service, explain the damage, and discuss two possible arrangements.',
    meaning: '이사할 집의 창문이 깨졌습니다. 수리 업체에 전화해 상태를 설명하고 처리 방법 두 가지를 상의해 보세요.',
    steps: [['고장 설명', '어디에 있는 창문이 어떤 상태인가요?'], ['대안 두 가지', '일정이나 처리 방식이 다른 대안을 제안해 보세요.'], ['확인', '가능한 방법과 방문 시간을 물어보세요.']] },
  { key: 'celebrations_local_disruption', topic: 'celebrations', title: '축제로 생기는 동네 문제와 개선', type: 'opinion', detail: '이슈·대안', source: 'daebal_2024', evidence: '2024년 2월: 축제로 생기는 지역 문제',
    prompt: 'What difficulties can a local festival create for residents? Discuss one issue and suggest a practical improvement.',
    meaning: '동네 축제가 주민에게 어떤 어려움을 줄 수 있나요? 문제 한 가지와 현실적인 개선 방법을 이야기해 주세요.',
    steps: [['문제 선택', '소음이나 이동 불편 등 무엇이 떠오르나요?'], ['영향', '주민의 일상에 어떤 영향을 주나요?'], ['개선', '주민과 방문객에게 도움이 될 방법은 무엇인가요?']] },
  { key: 'work_company_description', topic: 'work', title: '알고 있는 회사 소개', type: 'description', detail: '조직 묘사', source: 'torong_2020', evidence: '어려운 문제: 회사 소개',
    prompt: 'Introduce a company you know. What does it provide, who uses it, and how is it organized?',
    meaning: '알고 있는 회사를 소개해 주세요. 무엇을 제공하고, 누가 이용하며, 어떤 조직인가요?',
    steps: [['회사', '근무 경험이 없어도 알고 있는 회사를 골라보세요.'], ['하는 일', '어떤 제품이나 서비스를 제공하나요?'], ['구성', '알고 있는 부서나 역할을 이야기해 보세요.']] },
  { key: 'work_company_history', topic: 'work', title: '회사의 시작과 성장 과정', type: 'change_over_time', detail: '시간에 따른 변화', source: 'torong_2020', evidence: '어려운 문제: 회사의 역사',
    prompt: 'Describe how a company you know has developed. What was it like earlier, and what has changed as it grew?',
    meaning: '알고 있는 회사의 발전 과정을 설명해 주세요. 예전에는 어땠고 성장하면서 무엇이 달라졌나요?',
    steps: [['이전 모습', '그 회사의 예전 모습으로 무엇을 알고 있나요?'], ['변화', '제품이나 규모 등 무엇이 바뀌었나요?'], ['현재', '지금은 어떤 회사가 되었나요?']] },
  { key: 'art_two_works_comparison', topic: 'art', title: '서로 다른 작가의 작품 비교', type: 'comparison', detail: '대상 비교', source: 'torong_2020', evidence: '페인팅: 작가 두 명의 작품 비교',
    prompt: 'Choose works by two different artists. Compare their appearance, style, and the impressions they give you.',
    meaning: '서로 다른 작가의 작품을 골라 모습과 표현 방식, 각각 주는 인상을 비교해 주세요.',
    steps: [['작품 고르기', '알고 있는 그림이나 사진 두 작품을 떠올려 보세요.'], ['보이는 차이', '색·형태·구성처럼 같은 기준으로 비교해 보세요.'], ['느낌', '각각 어떤 느낌을 주나요?']] },
  { key: 'art_debated_issue', topic: 'art', title: '미술 분야에서 의견이 갈리는 이슈', type: 'opinion', detail: '이슈·의견', source: 'torong_2020', evidence: '페인팅: 미술 분야의 논쟁 이슈',
    prompt: 'Discuss an art-related issue on which people disagree. Explain the different views and where you stand.',
    meaning: '미술 분야에서 의견이 갈리는 이슈를 이야기해 주세요. 서로 다른 관점과 본인의 생각을 설명해 주세요.',
    steps: [['이슈', '미술을 접하며 궁금했던 논쟁은 무엇인가요?'], ['다른 관점', '사람들이 각각 어떤 이유를 말하나요?'], ['내 의견', '나는 어느 쪽에 가깝고 왜 그런가요?']] },
  { key: 'geography_host_questions', topic: 'geography', title: '방문할 지역의 지리 정보 묻기', type: 'roleplay', detail: '질문하기', source: 'dc_2021', evidence: '11번: 외국인 친구에게 지리 질문',
    prompt: 'You will visit a friend abroad. Ask your friend three questions about the local landscape and getting around.',
    meaning: '해외에 있는 친구를 방문할 예정입니다. 지역의 지형과 이동에 관해 친구에게 질문 세 가지를 해보세요.',
    steps: [['방문 상황', '방문을 기대한다는 말로 시작해 볼까요?'], ['질문 세 가지', '지형과 주변 이동에 관해 서로 다른 내용을 물어보세요.'], ['준비', '여행 전에 확인하고 싶은 점을 정리하며 마쳐보세요.']] },
  { key: 'geography_travel_contrast', topic: 'geography', title: '여행에서 느낀 지형의 차이', type: 'comparison', detail: '대상 비교', source: 'dc_2021', evidence: '13번: 해외에서 느낀 지리적 차이',
    prompt: 'Think of a place abroad you have visited. How did its landscape differ from your home region?',
    meaning: '가본 해외 지역을 떠올려 주세요. 그곳의 지형은 본인이 사는 지역과 어떻게 달랐나요?',
    steps: [['두 지역', '어느 여행지와 사는 곳을 비교할까요?'], ['지형', '산·바다·평지 등에서 어떤 차이를 봤나요?'], ['인상', '그 차이가 왜 기억에 남았나요?']] },
  { key: 'cooking_food_buying_change', topic: 'cooking', title: '사람들의 식품 구매 방식 변화', type: 'change_over_time', detail: '시간에 따른 변화', source: 'dc_2021', evidence: '14번: 과거와 지금의 식품 구매',
    prompt: 'How has buying food changed in your community? Compare earlier shopping habits with what people do now.',
    meaning: '사는 지역에서 식품을 사는 방식은 어떻게 달라졌나요? 예전과 지금의 구매 습관을 비교해 주세요.',
    steps: [['예전', '예전에는 주로 어디에서 어떻게 샀나요?'], ['지금', '현재는 어떤 방식이 늘었나요?'], ['변화 이유', '왜 그런 변화가 생겼다고 생각하나요?']] },
  { key: 'cooking_food_safety_concern', topic: 'cooking', title: '사람들이 걱정하는 식품 안전', type: 'opinion', detail: '이슈·의견', source: 'dc_2021', evidence: '15번: 음식과 안전에 대한 걱정',
    prompt: 'What food-safety concern do people around you discuss? Explain why it matters and your own view.',
    meaning: '주변 사람들이 이야기하는 식품 안전 우려는 무엇인가요? 중요한 이유와 본인의 생각을 설명해 주세요.',
    steps: [['걱정', '음식을 고를 때 어떤 우려를 듣나요?'], ['이유', '사람들은 무엇 때문에 걱정하나요?'], ['내 생각', '나는 어떻게 생각하고 선택하나요?']] },
  { key: 'weather_country_climate', topic: 'weather', title: '우리나라의 전반적인 날씨', type: 'description', detail: '환경 묘사', source: 'precious_2026', evidence: '복기 5번: 나라의 날씨',
    prompt: 'Describe the weather in your country across the year. What should a visitor expect in different seasons?',
    meaning: '우리나라의 연중 날씨를 설명해 주세요. 방문객은 계절마다 어떤 날씨를 예상하면 되나요?',
    steps: [['계절', '일 년을 어떤 계절로 나눌 수 있나요?'], ['특징', '각 계절의 기온과 비·눈은 어떤가요?'], ['방문객', '방문하는 사람이 알아두면 좋을 특징은 무엇인가요?']] },
  { key: 'celebrations_places_routine', topic: 'celebrations', title: '기념일에 가는 곳과 하는 일', type: 'routine', detail: '일과·절차', source: 'precious_2026', evidence: '복기 3번: 기념일에 가는 곳',
    prompt: 'Where do you usually go for an important celebration? Describe who joins you and how you spend the day.',
    meaning: '중요한 기념일에는 보통 어디에 가나요? 누구와 함께하고 하루를 어떻게 보내는지 설명해 주세요.',
    steps: [['기념일', '본인에게 익숙한 날 하나를 골라보세요.'], ['장소와 사람', '누구와 어디에 가나요?'], ['하루 흐름', '그곳에서 무엇을 하며 하루를 보내나요?']] },
  { key: 'industry_major_sector', topic: 'industry', title: '우리나라의 대표 산업', type: 'description', detail: '산업 묘사', source: 'development_2021', evidence: '산업 콤보: 대표 산업',
    prompt: 'Describe a well-known industry in your country. What does it produce, and why is it important locally?',
    meaning: '우리나라의 잘 알려진 산업 하나를 설명해 주세요. 무엇을 생산하며 지역에서 왜 중요한가요?',
    steps: [['산업', '일상에서 접한 산업 하나를 골라보세요.'], ['하는 일', '어떤 제품이나 서비스를 만드나요?'], ['중요한 점', '사람들의 일상과 일자리에 어떻게 연결되나요?']] },
  { key: 'industry_representative_company', topic: 'industry', title: '대표 산업을 이끄는 회사', type: 'description', detail: '조직·산업 묘사', source: 'development_2021', evidence: '산업 콤보: 그 산업의 대표 회사',
    prompt: 'Choose a leading company in an industry you know. Explain its role in that industry and what makes it stand out.',
    meaning: '알고 있는 산업의 대표 회사를 골라 주세요. 그 산업에서 맡는 역할과 두드러지는 특징을 설명해 주세요.',
    steps: [['산업과 회사', '어떤 산업의 어느 회사를 말할까요?'], ['맡는 역할', '그 산업에서 무엇을 제공하나요?'], ['특징', '다른 회사와 구별되는 점은 무엇인가요?']] },
  { key: 'movies_after_viewing_routine', topic: 'movies', title: '영화를 본 뒤 하는 일', type: 'routine', detail: '일과·절차', source: 'development_2021', evidence: '영화 콤보: 관람 후 행동',
    prompt: 'What do you usually do after watching a movie? Describe the activities that follow and who you share them with.',
    meaning: '영화를 본 뒤에는 보통 무엇을 하나요? 이어서 하는 활동과 함께하는 사람을 설명해 주세요.',
    steps: [['직후', '영화가 끝나면 처음 무엇을 하나요?'], ['이어서', '감상을 나누거나 다른 활동을 하나요?'], ['함께하는 사람', '혼자일 때와 누군가와 함께일 때를 떠올려 보세요.']] },
  ...REPORTED_BATCH_TWO,
  ...REPORTED_BATCH_THREE,
  ...REPORTED_BATCH_FOUR,
  ...REPORTED_BATCH_FIVE,
];

export const reportedPack: QuestionCatalog = {
  families: [], variants: [],
};
for (const entry of REPORTED_QUESTIONS) {
  const pack = defineReviewedPack(entry.topic, [{
    id: `fam_${entry.key}`, title_ko: entry.title, task_type: entry.type,
    answer_intent: entry.prompt,
    variants: [{ id: `var_${entry.key}_1`, prompt_en: entry.prompt, meaning_ko: entry.meaning, answer_task: entry.prompt }],
  }]);
  reportedPack.families = [...reportedPack.families, ...pack.families];
  reportedPack.variants = [...reportedPack.variants, ...pack.variants];
}
