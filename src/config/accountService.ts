import type {AccountAgeReceipt} from './accountAge';
/** Local candidate copy/version. Publication requires owner review. Research is optional. */
export const ACCOUNT_SERVICE_VERSION=2;
export const ACCOUNT_SERVICE_COPY='계정으로 AI 답변을 만들려면 서비스 이용 안내를 확인해 주세요. 처음 제공되는 무료 3회는 첫 이용 기간의 3회에 포함되며 중복 지급되지 않습니다. 이후 매월 무료 3회, 유료 플랜은 무료분을 포함한 총 33회입니다. 횟수와 갱신일은 서버에서 확인하며 소진 시 추가 결제 없이 다음 갱신 또는 구독을 안내합니다. 녹음·입력의 AI 처리 안내는 별도로 확인하며 품질 연구 참여는 선택 사항입니다. 로그인 전 기기의 기록은 로그인 화면에서 안내한 범위에 따라 첫 계정에 연결되며, 다른 계정의 자료와는 분리됩니다.';
export type AccountServiceView={version:number;accepted:boolean;acceptedAtMs:number|null;researchRequired:false;ageDeclaration?:AccountAgeReceipt|null};
