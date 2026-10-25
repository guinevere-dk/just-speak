"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.QUESTION_BANK_TARGET = exports.QUESTION_SOURCES_CHECKED_AT = exports.QUESTION_SOURCES = void 0;
/** Static catalog evidence, never a licence to reproduce a site's question bank.
 * Candidate recollections are unverified memories; prompts in this app are authored separately.
 * Dates describe the source, not a claim that a task still occurs at a particular frequency.
 */
exports.QUESTION_SOURCES = {
    evening_2025: {
        title: '영포자의 오픽 학습 과정과 시험 후기', url: 'https://eveningdev.tistory.com/245',
        published: '2025-01-09', kind: 'candidate_recollection', locator: '시험 후기: 두 번의 시험 문제 구성',
        note: '재활용 설명과 호텔 묘사·일과·경험을 회상한 개인 후기.',
    },
    dahyeda_2023: {
        title: '오픽 2주 독학 AL 후기', url: 'https://dahyeda.tistory.com/4',
        published: '2023', kind: 'candidate_recollection', locator: '시험 후기 > 3. 시험',
        note: '은행 계좌·카드 문제, 식료품점 경험, 음악 장르 비교를 회상한 후기.',
    },
    flower_2024: {
        title: '오픽 독학 13시간 IH 시험 후기', url: 'https://flower0.tistory.com/811',
        published: '2024-05-19', kind: 'candidate_recollection', locator: '오픽 시험에 나온 질문: 2024년 5월',
        note: '자전거 장소·활동·입문과 친척 집 열쇠 문제를 회상한 후기.',
    },
    englishexam_2022: {
        title: '오픽 시험 후기와 문제: 2022년 6월',
        url: 'https://englishexam.tistory.com/entry/오픽-시험-후기-및-시험-문제-22년-6월',
        published: '2022-06-07', kind: 'candidate_recollection', locator: '오픽 기출문제',
        note: '가족의 집안일 분담·어린 시절 집안일·하지 못한 일의 결과를 회상한 후기.',
    },
    daebal_2024: {
        title: '직접 응시하고 기록한 오픽 출제 질문 정리', url: 'https://daebal.tistory.com/14',
        published: '2024-01-15', kind: 'candidate_recollection', locator: '2023년 12월 / 2024년 2월 회상',
        note: '나라의 옷차림, 주거 문의·수리, 축제의 지역 문제를 기록한 후기.',
    },
    torong_2020: {
        title: '오픽 AL 시험 후기', url: 'https://toronglife.tistory.com/191',
        published: '2020-10-23', kind: 'candidate_recollection', locator: '시험 AL 기출 문제 > 어려운 문제 / 페인팅',
        note: '회사 소개·역사와 작품 비교·미술 관련 이슈를 회상한 후기.',
    },
    dc_2021: {
        title: '오픽 시험 후기: 국내여행·지리·음식',
        url: 'https://gall.dcinside.com/mgallery/board/view/?id=opic&no=19249',
        published: '2021-02-10', kind: 'candidate_recollection', locator: '본문 11~15번 회상',
        note: '지리 질문·해외 지리 비교·식품 구매 변화·안전에 관한 회상. 익명 후기.',
    },
    precious_2026: {
        title: '오픽 첫 시험 IH 후기', url: 'https://dev-with-precious-dreams.tistory.com/m/344',
        published: '2026-04-26', kind: 'candidate_recollection', locator: '실전 질문/답변 복기: 3·5번',
        note: '기념일에 가는 곳과 나라의 날씨를 회상한 후기.',
    },
    development_2021: {
        title: 'OPIC 시험 후기: 영화와 산업', url: 'https://the-story-of-development-growth.tistory.com/25',
        published: '2021-09-11', kind: 'candidate_recollection', locator: '영화 콤보 / 산업 콤보 (검색 색인에서도 확인)',
        note: '영화 관람 뒤의 활동, 대표 산업과 회사를 회상한 후기.',
    },
    xong_2023: {
        title: '2023년 8월 2일 오픽 시험 복기', url: 'https://xong2.tistory.com/24',
        published: '2023-08-02', kind: 'candidate_recollection', locator: '문제 복기 2~4·11번',
        note: '반려견 묘사·일과·첫 만남과 해외 휴대전화 이용 문의를 회상한 개인 후기.',
    },
    hungdung_2024: {
        title: '오픽 IH 후기와 기출 복기', url: 'https://hungdung99.tistory.com/176',
        published: '2024-02-06', kind: 'candidate_recollection', locator: '기출 복기 및 답변 3·8~10번',
        note: '커리어 개발 방식과 선호 가구·최근 구매·가구 문제를 회상한 후기.',
    },
    darkhustler_2023: {
        title: '오픽 이틀 준비 IM3 후기', url: 'https://darkhustler.tistory.com/47',
        published: '2023-09-24', kind: 'candidate_recollection', locator: '실제 시험: 질문과 답변 예 1·2',
        note: '독서 입문 계기와 친구와 대화하는 주제를 회상한 후기. 준비용 예제는 제외.',
    },
    dc38318_2024: {
        title: '첫 오픽 IH 후기와 질문 회상', url: 'https://gall.dcinside.com/mgallery/board/view/?id=opic&no=38318',
        published: '2024-06-06', kind: 'candidate_recollection', locator: '질문 2~4·15번',
        note: '하이킹 일과·입문·경험과 세대별 인터넷 이용 차이를 회상한 익명 후기.',
    },
    backup_dec26_2021: {
        title: '2021년 12월 26일 오픽 질문 회상', url: 'https://backuporigin.tistory.com/entry/OPIc-오픽-영어-난이도-6-7-질문-리스트-공유',
        published: '2022-01-01', kind: 'candidate_recollection', locator: '질문 리스트 8·11~13번',
        note: '어린 시절 기술과 독서 봉사 관련 질문·문제·반응을 회상한 후기.',
    },
    backup_dec15_2021: {
        title: '2021년 12월 15일 오픽 질문 회상', url: 'https://backuporigin.tistory.com/entry/오픽-영어-후기-난이도-5-5질문-모음',
        published: '2021-12-30', kind: 'candidate_recollection', locator: '시험 질문 리스트 11~14번',
        note: '축구장 예약·이중 사용 문제·최근 경기와 지역별 축제 비교를 회상한 후기.',
    },
    backup_oct16_2021: {
        title: '2021년 10월 16일 오픽 질문 회상', url: 'https://backuporigin.tistory.com/entry/OPIC-영어-시험-후기-2021년-10월-16일',
        published: '2021-10-17', kind: 'candidate_recollection', locator: '질문 리스트 6·7·14·15번',
        note: '최근 옷 구매·계절별 옷차림·재활용 품목 변화·관련 이슈를 회상한 후기.',
    },
    tasha_2024: {
        title: '오픽 6-6 첫 시험 IH 후기', url: 'https://tashapark.tistory.com/entry/오픽-6-6-시험-후기-ㅎ-한-문제-시간-조절-실패ㅜ-하나는-스킵함',
        published: '2024-06-19', kind: 'candidate_recollection', locator: '질문 회상: 수영 / 해변 롤플레이',
        note: '수영장과 수영 일과, 해변 계획의 질문·변경 상황을 회상한 후기. 기억이 모호한 문항은 제외.',
    },
    lifeofsw_2024: {
        title: '2024년 3월 31일 오픽 시험 후기', url: 'https://lifeofsw.tistory.com/m/76',
        published: '2024-03-31', kind: 'candidate_recollection', locator: '출제 문제: 휴일 / 집 / IHU',
        note: '최근 휴일·좋아하는 방·이웃 나라의 변화와 뉴스를 회상한 개인 후기.',
    },
    niagara_2024: {
        title: '오픽 문제 복기: 약속·파티·건강', url: 'https://niagarapokpo.tistory.com/166',
        published: '2024-02-03', kind: 'candidate_recollection', locator: '나온 문제들 복기 9·11·14·15번',
        note: '어린 시절 약속·파티 준비 문의·건강에 대한 세대별 관점과 이슈를 회상한 후기.',
    },
    chrishan_2024: {
        title: '5회 응시 후 IH 후기와 문제 복기', url: 'https://chrishan.tistory.com/entry/오픽-IH-등급-공부-방법-5수-끝에-IH-달성',
        published: '2024-10-27', kind: 'candidate_recollection', locator: '시험 문제 복기: House / Music / 은행',
        note: '집을 바꾼 일·주거 뉴스·좋아하는 가수·은행에서의 나쁜 경험을 회상한 후기.',
    },
    jemian_2025: {
        title: '2025년 오픽 시험 후기: 호텔·자전거', url: 'https://jemian.tistory.com/184',
        published: '2025-04-05', kind: 'candidate_recollection', locator: '돌발 호텔 / 롤플레잉 자전거 11·12번',
        note: '방문한 호텔과 자전거를 빌려주기 전 질문·고장 후 수리 문의를 회상한 후기.',
    },
    anhoya_2026: {
        title: '첫 오픽 IH 후기와 실제 문항', url: 'https://anhoya-lab.tistory.com/32',
        published: '2026-09-19', kind: 'candidate_recollection', locator: '실제로 나왔던 문항',
        note: '환경 실천·예약·친척 집 돌봄 과제를 회상한 개인 후기.',
    },
    habitual_2024: {
        title: '2024년 12월 11일 오픽 문제 복기', url: 'https://habitualtask-song.tistory.com/8',
        published: '2024-12-11', kind: 'candidate_recollection', locator: '문제 목록 5·9·11·15번',
        note: '여행지 사람들·카페 입문·집 초대 문의·음악 기기 의견. 모호한 사고 문항은 제외.',
    },
    nomad_2021: {
        title: '2021년 8월 31일 오픽 시험 복기', url: 'https://nomad-lea.tistory.com/120',
        published: '2021-09-01', kind: 'candidate_recollection', locator: '교통수단 질문 / 롤플레이 6번',
        note: '교통수단 변화와 특강 첫날 결석 사과 상황을 회상한 후기.',
    },
    hoyong_2024: {
        title: '오픽 AL 독학 후기와 예약 과제', url: 'https://hoyong13.tistory.com/106',
        published: '2024-07-13', kind: 'candidate_recollection', locator: '문제 내용 2번',
        note: '어린 시절 생활서비스 예약 방식과 이유를 회상한 후기. 이해하지 못한 문항은 제외.',
    },
    haley_2025: {
        title: '오픽 6-6 후기와 문제 복기', url: 'https://haley30.tistory.com/317',
        published: '2025-06-30', kind: 'candidate_recollection', locator: '셤문제 복기 2~4번',
        note: '지형 묘사·사람들의 야외 활동·지형과 관련된 기억을 회상한 후기.',
    },
    himmel_2021: {
        title: '오픽 IH에서 AL 후기와 기출 회상', url: 'https://pink-purple-himmel.tistory.com/11',
        published: '2021-04-05', kind: 'candidate_recollection', locator: '기출 문제 > 산업 / 악기샵 예약 문의',
        note: '회사의 초기 어려움과 악기점 문의 과제를 회상한 후기. 세부 내용 없는 악기 문제는 제외.',
    },
    mirimeter_2024: {
        title: '2024년 3월 일산센터 오픽 문제 회상', url: 'https://mirimeter.tistory.com/53',
        published: '2024-03-29', kind: 'candidate_recollection', locator: '질문 기출 > 미용실·재활용·캠핑·자전거 콤보',
        note: '2024년 3월 16일 응시 후 기록. 아이를 돕는 상황과 자전거 변화·이슈 포함.',
    },
    chanim_2024: {
        title: '오픽 AL 후기와 실제 시험 문제', url: 'https://chanim.tistory.com/m/53',
        published: '2024-06-07', kind: 'candidate_recollection', locator: '02. 본론 > 실제 시험 질문 8~13번',
        note: '기술 변화·헬스장 등록 문의·약속 취소 과제를 회상한 후기.',
    },
    aiden_2022: {
        title: '2022년 10월 23일 오픽 응시 문항 회상', url: 'https://aidenfleury.tistory.com/12',
        published: '2022-11-07', kind: 'candidate_recollection', locator: '내가 푼 문제 > 요가·기술·영화',
        note: '요가·기술 보고서 롤플레이·영화 변화와 대화를 회상. 물음표로 적은 건강 문항은 제외.',
    },
    lita_2022: {
        title: '대학연합 오픽 IH 후기와 받은 질문', url: 'https://litahan0519.tistory.com/218',
        published: '2022-02-01', kind: 'candidate_recollection', locator: '받은 질문들 > 건강·그림·주거 기술',
        note: '건강과 그림 과제를 회상한 후기. 실제 목록 앞의 날씨 연습문제는 제외.',
    },
    deardoer_2023: {
        title: '2023년 1월 20일 오픽 5-5 회상', url: 'https://deardoer.tistory.com/68',
        published: '2023-01-25', kind: 'candidate_recollection', locator: '2023년 1월20일 5-5 후기 > 가구 롤플레이 / 탁구 장비',
        note: '가구점 문의·배송 문제와 탁구 장비 묘사. 불확실한 모임 비교는 제외.',
    },
    excelsu_2022: {
        title: '2022년 7월 9일 오픽 IH 후기', url: 'https://excelsu.tistory.com/29',
        published: '2022-07-15', kind: 'candidate_recollection', locator: '시험후기 > 게임·음악·웹사이트 헬프데스크',
        note: '게임 취향·어린 시절·게임 시간과 과거 음악, 사이트 오류 문의를 회상한 후기.',
    },
    jayy_2025: {
        title: '오픽 IM2에서 IH 후기와 문제 회상', url: 'https://96jayy.tistory.com/2',
        published: '2025-04-05', kind: 'candidate_recollection', locator: '문제와 내 답변 > 2·4·7·11·12·14번',
        note: '축구·건강 관리 변화·날씨와 옷 롤플레이·게임 마케팅 변화. 불확실한 5·6·15번 제외.',
    },
    jspark_2018: {
        title: '오픽 IH 후기와 축구·공원·독서 과제', url: 'https://jsparkk.tistory.com/3',
        published: '2018-03-06', kind: 'candidate_recollection', locator: '시험 당일 > 3) 문제',
        note: '공원 제안·특별한 경험과 건강 우선순위·추천 도서를 회상한 개인 후기.',
    },
    alasco_2023: {
        title: '2023년 12월 27일 오픽 학생 서베이 후기',
        url: 'https://alasco-footprint.tistory.com/entry/OPIc-2023년-12월-27일-응시-후기-학생-서베이',
        published: '2023-12-28', kind: 'candidate_recollection', locator: '질문 복기 > 3·5~9·11·12·14번',
        note: '작가·교수·수업·산업 전문가·야구 관람 롤플레이·전국 주거 변화. 기억 못한 문항 제외.',
    },
    me_2026: {
        title: '10년 만의 오픽 재응시와 15문항 회상', url: 'https://me.tistory.com/787',
        published: '2026-04-11', kind: 'candidate_recollection', locator: '받은 15문항 > 2~10·15번',
        note: '직장 교육·자동차·사진 촬영·업무 방식 변화. 잘못 이해한 축구 문의 제외.',
    },
    dc47039_2026: {
        title: '2026년 1월 오픽 응시 후기와 문항 세트', url: 'https://gall.dcinside.com/mgallery/board/view/?id=opic&no=47039',
        published: '2026-01-22', kind: 'candidate_recollection', locator: 'Set 3 악기 연주 / 14·15번 식문화·식당 비교',
        note: '악기 연주·입문·경험과 식문화 변화·식당 규모 비교를 회상한 익명 후기.',
    },
    marumong_2024: {
        title: '일주일 독학 IH 후기와 받은 문제', url: 'https://marumong.tistory.com/38',
        published: '2024-03-10', kind: 'candidate_recollection', locator: '서베이 선택과 받은 문제 > 운동 수업 / 학교 기술',
        note: '운동 수업 준비·과거 수업·운동 후 일과와 학교 기술을 회상한 후기.',
    },
    chris_2024: {
        title: '2024년 9월 오픽 IH 질문 기록', url: 'https://chrisnote.tistory.com/21',
        published: '2024-09-21', kind: 'candidate_recollection', locator: 'Survey선택 및 답변 > 4·6~8번',
        note: '집안일 분담의 공정성, 게임 화면·입문·기억을 회상한 후기.',
    },
    lifesimlee_2022: {
        title: '오픽 AL 후기와 실제 출제 질문 회상', url: 'https://lifesimlee.tistory.com/18',
        published: '2022', kind: 'candidate_recollection', locator: '출제유형/질문 > 5·8~10·12번',
        note: '여행지 비교·첫 카메라 구매·어릴 때 재활용·환경 교육·인터넷 이점을 회상. 게시 연도 단위 기록이며 모호한 카메라 질문은 제외.',
    },
    fancysailor_2023: {
        title: '2023년 11월 12일 오픽 IH 후기', url: 'https://fancysailor.tistory.com/372',
        published: '2023-11-25', kind: 'candidate_recollection', locator: '실제 시험 문제 회상 > 4·7·8번',
        note: '가구 변화와 집 초대 전 가족에게 질문·초대 불가 대안을 회상. 준비용 예제는 사용하지 않음.',
    },
    yeonsblee_2020: {
        title: '2020년 두 차례 오픽 응시 질문 회상', url: 'https://yeonsblee.tistory.com/39',
        published: '2020', kind: 'candidate_recollection', locator: '2020-02-26 / 2020-03-28 시험 질문 목록',
        note: '영화 장르·예약 종류·항공편 지연 문의·고객 미팅 대안·최근 대화. 게시 연도 단위로 기록.',
    },
    boboss_2021: {
        title: '오픽 IH 후기와 은행·음악·공원 질문',
        url: 'https://bobosszone.tistory.com/entry/오픽-아무말-대잔치하고-IH받은-후기feat오픽노잼',
        published: '2021-05-01', kind: 'candidate_recollection', locator: '시험 질문 목록 > 은행·음악 경험·재활용 RP·공원',
        note: '개인이 회상한 과제 목록이며 목록의 16번 표기를 공식 시험 문항 수로 간주하지 않음. 개인 답안은 사용하지 않음.',
    },
    gygyna_school_2016: {
        title: '오픽 후기의 실제 학교 질문', url: 'https://gygyna.tistory.com/8',
        published: '2016-08-22', kind: 'candidate_recollection', locator: '실제로 받은 학교 질문 1~3번',
        note: '수강 신청·전공 수업·학생 하루 일과. 최신 출제 빈도를 보증하는 자료는 아님.',
    },
    gygyna_roleplay_2016: {
        title: '오픽 응시 롤플레이와 후반 비교 질문 회상', url: 'https://gygyna.tistory.com/9',
        published: '2016-08-23', kind: 'candidate_recollection', locator: '실제 질문 > 차량 고장 도움 요청 / 여행 블로그 / SNS와 편지',
        note: '직접 응시한 상황과 비교 과제를 회상한 글. 기존 친구 집 방문 질문과 겹치는 초대 문의는 제외.',
    },
    dc49784_2026: {
        title: '2026년 8월 21일 오픽 문제 복기', url: 'https://gall.dcinside.com/mgallery/board/view/?id=opic&no=49784',
        published: '2026-08-23', kind: 'candidate_recollection', locator: '질문 목록 > 4·6·14·15번',
        note: '어린 시절 휴일·협업 문제·해외여행 변화·정보 대화를 회상. 초대 주체를 못 들었다고 한 RP는 제외.',
    },
    lifesightseeing_2025: {
        title: '변재일의 2025년 1월 8일 오픽 AL 후기',
        url: 'https://kr.linkedin.com/posts/lifesightseeing_englishproficiency-careerdevelopment-globalsuccess-activity-7293033152241967104-2-_t',
        published: '2025', kind: 'candidate_recollection', locator: '실질적으로 나온 문제들 > SET 2·3 / Dialogue / 어려운 문제',
        note: '직업 선택·멘토·과거 치과 기억·면허 교환 상황·수영장 변화·수영 경기 이슈. 게시일은 연도 단위이며 1월 8일은 응시일. 법규나 의료 정보의 근거로 사용하지 않음.',
    },
    hodaddy_2023: {
        title: '직장인의 오픽 IH 후기와 5월 27일 문항 복기', url: 'https://hodaddy1.tistory.com/4',
        published: '2023-07-03', kind: 'candidate_recollection', locator: '6. 시험당일 > 시험문제 복기 표 4·6·12번',
        note: '자전거 모습·주행 경험·출장 불가를 상사와 상의하는 과제. 응시자 답변과 공부용 스크립트는 사용하지 않음.',
    },
    chijunnojam_2020: {
        title: '2020년 1월 22일 오픽 IH 출제 질문 회상', url: 'https://chijunnojam.tistory.com/1',
        published: '2020-02-03', kind: 'candidate_recollection', locator: '1. 성적인증 및 출제질문 > 하이킹·지형·공원',
        note: '하이킹 장소·자연 명소 추천과 공원에서 어른/아이 비교. 일반 공부 예제는 수록하지 않음.',
    },
    ddongjjang_2023: {
        title: '2023년 9월 오픽 재응시 문항 기록', url: 'https://ddongjjang89.tistory.com/192',
        published: '2023-09-17', kind: 'candidate_recollection', locator: '9/17일 14:20분 시험 문제 > Pet / Supervisor & Manager / 15번',
        note: '글 제목의 2025와 달리 본문·게시일은 2023. 날짜 충돌을 그대로 기록. 이해하지 못했다고 적은 캠핑 RP 제외, 관리 업무 연계 질문은 한 과제로 통합.',
    },
    dc19598_2021: {
        title: '오픽 IH 후기와 학교 첫날·독서 문제 회상', url: 'https://gall.dcinside.com/mgallery/board/view/?id=opic&no=19598',
        published: '2021', kind: 'candidate_recollection', locator: '학교 1·2 / 독서 2',
        note: '학교 첫날 문제와 해결은 한 과제로 통합. 책 내용 묘사는 추천 이유와 구분. 불명확한 기술 질문 제외, 게시 연도 단위 기록.',
    },
    dc49081_2026: {
        title: '유학생 오픽 응시 후 대학·음악 질문 회상', url: 'https://gall.dcinside.com/mgallery/board/view/?id=opic&no=49081',
        published: '2026-06-20', kind: 'candidate_recollection', locator: '음악 후반 > 일렉트로니카의 과거와 새로운 악기',
        note: '전자음악 제작 도구의 변화를 회상. 모호한 상대·상황을 임의의 실제 기출로 단정하지 않음.',
    },
    theqoo_2019: {
        title: '2019년 2월 오픽 응시 후기', url: 'https://theqoo.net/review/1019937415',
        published: '2019-02-25', kind: 'candidate_recollection', locator: '질문 5·11~13번',
        note: '야외 스포츠·인기 음악 기기·도서관 컴퓨터 문의와 고장 대안. 응시자의 개인 답변은 사용하지 않음.',
    },
    hack306057_2019: {
        title: '오픽 응시 후기의 자전거 구매·고려사항 질문', url: 'https://www.hackers.ac/community/class-review/306057',
        published: '2019', kind: 'candidate_recollection', locator: '실제 시험 회상 > 자전거 매장 RP / 자전거 타기 전 고려사항',
        note: '새 자전거 구매 문의·색상 및 브레이크 문제·고려사항을 회상. 게시 연도 단위 기록.',
    },
    hack307409_2019: {
        title: '2019년 7월 응시 건강 음식·마켓 롤플레이 회상',
        url: 'https://m.hackerslive.co.kr/app/board/view?board_id=cur_afterclass&lecture_id=&notice=&search_campus=1004&search_string=&search_subject=&search_user_number=&type=board&uid=307409',
        published: '2019', kind: 'candidate_recollection', locator: '2019-07-01 응시 질문 목록 5~7번',
        note: '검색 색인에서 확인한 응시자의 마켓 문의·불만·음식 경험. 직접 페이지 열람 재시도는 실패했으므로 확인 경로를 구분. 불만의 구체적 상품 상태는 연습용 작성.',
    },
    hack303034_2019: {
        title: '오픽 응시 후기의 건강 음식 묘사', url: 'https://www.hackers.ac/community/class-review/303034',
        published: '2019', kind: 'candidate_recollection', locator: '실제 응시 질문 회상 > 건강 음식 묘사',
        note: '검색 색인에서 실제 질문 부분을 확인. 상세 URL 직접 열람은 실패했으며 강의 예제와 구분해 음식 묘사만 사용. 게시 연도 단위 기록.',
    },
    hack304189_2019: {
        title: '오픽 응시 후기의 헬스장 시설 불일치 상황', url: 'https://m.hackers.ac/community/board/cur_afterclass/304189',
        published: '2019', kind: 'candidate_recollection', locator: '실제 시험 RP > 광고와 다른 헬스장 시설',
        note: '검색 색인에서 상황 과제를 확인. 직접 페이지 열람 재시도는 실패했으며 정확한 문구나 공식 원문으로 주장하지 않음. 게시 연도 단위 기록.',
    },
    hack351754_2024: {
        title: '첫 오픽 IH 후기의 가족 집 비교', url: 'https://www.hackers.ac/community/class-review/351754',
        published: '2024-03-31', kind: 'candidate_recollection', locator: '다음은 제가 받았던 질문 > 돌발: 지금 집과 가족 집 비교',
        note: '김태은의 실제 응시 질문 표. 현재 내 집과 다른 가족 집의 비교를 과거/현재 내 집 비교와 구분.',
    },
    hack359245_2025: {
        title: '2025년 3월 7일 오픽 응시 문항 회상', url: 'https://www.hackerslive.co.kr/community/class-review/359245',
        published: '2025-03-10', kind: 'candidate_recollection', locator: '시험 질문 > 6·10·14번',
        note: '첫 공원 방문·최근 호텔 방문·가전의 생활상 이점을 회상. 최근 방문과 인상 깊은 경험이 별도였음을 보존.',
    },
    hack362204_2025: {
        title: '2025년 7월 4일 오픽 응시 질문 회상', url: 'https://www.hackers.ac/community/class-review/362204',
        published: '2025-07-09', kind: 'candidate_recollection', locator: '시험 질문 회상 > 버스·지하철 경험 / 하이킹에 유용한 기기',
        note: '교통수단의 실제 경험과 하이킹 기기 묘사. 기기 주제라는 이유로 임의의 첨단 기술 질문을 파생하지 않음.',
    },
    hack_leejaeyoung_2023: {
        title: '이재영의 두 차례 오픽 IH 응시 질문 목록',
        url: 'https://www.hackers.ac/lecture/review-iframe?p=26&t_name=%C3%80%C3%93%C3%81%C3%B6%C3%87%C3%BD&tc_id=500529',
        published: '2023-06-27', kind: 'candidate_recollection', locator: '이재영 2023.06.27 > 0-1 첫 번째 시험 / 0-2 두 번째 시험',
        note: '검색 색인으로 확인한 작성자·게시일·실제 시험 목록. 여러 후기가 있는 페이지이므로 해당 작성자만 사용. 불명확한 앱 질문 제외, 캠핑 경험 중복 통합.',
    },
    hack303832_2019: {
        title: '오픽 AL 후기의 시험문제 리뷰', url: 'https://www.hackers.ac/community/class-review/303832',
        published: '2019-06-14', kind: 'candidate_recollection', locator: '2. 시험문제 리뷰 > 하이킹 RP / Music',
        note: '직장 하이킹·참가자 두 시간 지각·실제 지각 경험과 음악가 비교. 답안의 개인 이야기는 사용하지 않음.',
    },
    hack289402_2018: {
        title: '오픽 AL 후기의 가구·영화관·하이킹 문항',
        url: 'https://www.hackers.ac/community/class-review/289402?lecture_id=&notice=&search_campus=&search_string=&search_subject=&search_user_number=&type=board',
        published: '2018', kind: 'candidate_recollection', locator: '시험문제 > 6·10·11·13~15번',
        note: '가구 변경·영화 표 문의/오류·하이킹 선호/변화/비교. 문구는 회상이며 게시 연도 단위 기록.',
    },
    hack303039_2019: {
        title: '오픽 AL 응시 후기의 분실 경험 질문', url: 'https://www.hackers.ac/community/class-review/303039',
        published: '2019', kind: 'candidate_recollection', locator: '4) 돌발 > 4-1 분실한 물건·사람·장소·결과',
        note: '질문을 기억한다고 명시한 부분의 과제만 사용. 기억나지 않는 서베이 문제나 응시자 개인 답안은 사용하지 않음. 게시 연도 단위 기록.',
    },
    hack316610_2020: {
        title: '오픽 응시 후기의 교통수단·배우 소식 질문',
        url: 'https://sat.hackers.ac/community/class-review/316610?campusMode=&cat=&keyword=&orderby=&p=359&sort=&teacherId=&where=',
        published: '2020', kind: 'candidate_recollection', locator: '제가 본 시험문제 > 4·5·13번',
        note: '나라에서 일반적인 교통수단·어릴 적 여행 교통·좋아하는 배우와 뉴스. 게시 연도 단위 기록.',
    },
    hack345533_2023: {
        title: '오픽 IH 응시 후기의 재활용 인식·집 휴가', url: 'https://www.hackers.ac/community/class-review/345533',
        published: '2023', kind: 'candidate_recollection', locator: '시험문제 회상 > 집에서 보내는 휴가 / Recycling 과거·현재 사람들 생각',
        note: '재활용 품목이 아닌 인식 변화와 휴가 중 집 방문객을 회상. 게시 연도 단위 기록.',
    },
};
exports.QUESTION_SOURCES_CHECKED_AT = '2026-10-25';
exports.QUESTION_BANK_TARGET = 1000;
