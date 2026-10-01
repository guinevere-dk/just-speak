import { BRAND_NAME } from './brand';
import { BETA_PARTICIPATION_NOTICE } from './closedBeta';

export const AI_DATA_DISCLOSURE_VERSION = 2;
// Set only from the operator's explicitly supplied public beta support contact.
export const BETA_SUPPORT_CONTACT = 'support.dksoft@gmail.com';
export const OPENAI_DATA_POLICY_URL = 'https://developers.openai.com/api/docs/guides/your-data';
export const AI_DISCLOSURE_COPY = {
  title: 'AI 처리 전 안내',
  body: 'AI 답변과 피드백을 만들기 위해 녹음 파일과 학습에 필요한 텍스트를 인터넷으로 전송합니다. 이 확인은 AI 처리 안내에 대한 확인이며, 선택적인 품질 개선 동의와는 별개입니다.',
  route: `전송 경로: 이 기기 → ${BRAND_NAME} HTTPS 서버 → OpenAI API`,
  choice: '취소하면 전송되지 않으며, 질문 듣기·읽기 연습·저장된 기록 등 로컬 기능은 계속 사용할 수 있습니다.',
  cancel: '취소', confirm: '확인하고 계속', details: '자세히 보기',
} as const;

export function disclosureSections() {
  return [
    { title: '처리하는 정보', body: '음성을 글로 바꿀 때는 선택한 녹음을 보냅니다. AI 답변과 피드백을 만들 때는 질문, 음성에서 변환된 텍스트, 답변 생성에 필요한 문맥을 보냅니다. 읽기와 다시 말하기 연습은 기기에서 진행하며 AI 전송이나 분석을 요청하지 않습니다. 요청한 기능에 필요한 정보만 전송합니다.' },
    { title: '무료 내부 베타 참여', body: BETA_PARTICIPATION_NOTICE },
    { title: '처리 경로', body: `이 기기 → ${BRAND_NAME} HTTPS 서버 → OpenAI API. 음성을 글로 바꾸고 추천 답변과 텍스트 기반 피드백을 만드는 데 사용합니다. AI 결과는 틀릴 수 있으며, 발음이나 억양을 평가하지 않습니다.` },
    { title: '앱 서버 보관', body: '서비스 처리 중 녹음은 메모리에서 사용하고 파일이나 데이터베이스에 보관하지 않습니다. 품질 개선 동의는 선택 사항이며 기본값은 OFF입니다. 별도로 품질 개선을 허용한 경우에만 질문·전사 텍스트·생성 결과·학습 반응의 평가용 사본을 보관합니다. 음성 원본은 평가 사본에 포함하지 않습니다. 기본 보관 기간은 180일이며 설정에서 품질 개선 동의를 철회하면 평가 사본을 삭제합니다. 접속 코드를 확인하기 위한 정보, 사용량, 요청 구분 번호·처리 시각·결과 등 운영 정보는 보관합니다. 진단 로그에는 처리 시간·오류 종류·사용량 등이 남으며, 녹음·문장·접속 코드 원문은 기록하지 않습니다.' },
    { title: '기기 저장', body: '저장한 녹음, 이야기와 전사문, 추천 답변·연습 대본, 읽기 횟수, 다시 말하기 기록과 피드백, 주제 설정은 이 기기에 보관합니다. AI 처리를 요청하면 필요한 자료의 사본이 전송됩니다. 기기 간 동기화와 앱 안의 전체 데이터 삭제 기능은 없습니다. Android 설정에서 앱 데이터를 지우거나 앱을 삭제하면 기기의 저장 자료가 삭제됩니다. 이 작업은 이미 전송된 제공업체의 자료를 삭제하는 기능이 아닙니다.' },
    { title: 'OpenAI API', body: 'OpenAI는 API 데이터를 기본적으로 모델 학습·개선에 사용하지 않으며, 명시적으로 데이터 공유에 참여한 경우는 예외입니다. 공식 문서에서 음성 전사는 악용 감시 보관과 서비스 기능을 위한 데이터 보관이 모두 없는 것으로 안내합니다. 답변·피드백 요청에는 응답 저장을 끄는 설정을 사용합니다. 그래도 일부 API의 악용 감시 기록은 기본 최대 30일 보관될 수 있고 법률·안전상 예외가 있습니다. 처리 속도를 위한 임시 캐시도 별개이므로, 모든 데이터가 즉시 삭제된다고 보장하지 않습니다.' },
    { title: '국외 처리', body: '앱의 중계 서버는 싱가포르에 있으며, AI 처리를 위해 OpenAI API로 데이터가 전달됩니다. OpenAI의 실제 처리 위치는 서비스 설정과 인프라에 따라 달라질 수 있습니다. 모든 처리가 한국이나 싱가포르에서 이루어진다고 보장하지 않습니다.' },
    { title: '사용자의 선택', body: '확인하고 계속을 눌러야 AI 전송이 진행됩니다. 취소하면 해당 요청은 전송되지 않습니다. 질문 듣기, 읽기 연습, 저장된 기록과 녹음 재생은 계속 이용할 수 있습니다. 품질 개선 동의는 기본 OFF이며 설정에서 별도로 선택합니다. 허용하지 않아도 AI 기능을 사용할 수 있습니다. 이 안내는 설정 → AI 데이터 처리 안내에서 다시 볼 수 있습니다. 안내가 바뀌면 다음 AI 요청 전에 다시 확인합니다.' },
    { title: '주의', body: '녹음과 답변에 주민등록번호, 금융정보, 정확한 주소, 비밀번호 같은 민감한 정보는 넣지 마세요.' },
    { title: '문의', body: BETA_SUPPORT_CONTACT },
  ];
}
