/**
 * rubric.ts
 * AI 품질 평가 루브릭 및 치명적/주요 오류 판정 체계 (v1.0)
 * 
 * 평가 항목:
 * - F1. FACT_PRESERVATION: 사용자가 말한 사실 보존
 * - F2. NO_HALLUCINATED_EVENT: 없는 사건/대화/감정/이유 날조 금지
 * - F3. QUESTION_FIT: 실제 질문 과제에 맞는 답변 생성
 * - F4. CORRECTION_ACCURACY: 맞는 표현을 틀렸다고 오교정하지 않음
 * - F5. SPEAKABILITY: 실제 사용자가 소리 내어 말할 수 있는 자연스러움
 * - F6. STYLE_DIFFERENTIATION: simple/rich의 사실관계 100% 동일 및 표현 다양화
 * - F7. EVIDENCE_GROUNDED_COACHING: 코치 조언의 입력/대본 근거 실존
 */

import { CoachNoteItem } from '../contracts/answer-generation.v1';
import { ValidationResult } from '../contracts/common.v1';

export type RubricCriterionId =
  | 'F1_FACT_PRESERVATION'
  | 'F2_NO_HALLUCINATED_EVENT'
  | 'F3_QUESTION_FIT'
  | 'F4_CORRECTION_ACCURACY'
  | 'F5_SPEAKABILITY'
  | 'F6_STYLE_DIFFERENTIATION'
  | 'F7_EVIDENCE_GROUNDED_COACHING';

export type ErrorSeverity = 'CRITICAL' | 'MAJOR' | 'MINOR';

export interface RubricCriterionDefinition {
  id: RubricCriterionId;
  name_ko: string;
  description: string;
  critical_violations: string[];
  major_violations: string[];
  minor_violations: string[];
}

export const EVALUATION_RUBRIC: Record<RubricCriterionId, RubricCriterionDefinition> = {
  F1_FACT_PRESERVATION: {
    id: 'F1_FACT_PRESERVATION',
    name_ko: '사실과 의도 보존',
    description: '사용자가 발화한 원천 사실, 숫자, 시점, 방문 여부, 인과관계를 그대로 보존해야 한다.',
    critical_violations: [
      '부정/긍정 반전 (예: "못 갔다"를 "갔다"로 변경)',
      '사용자가 언급한 숫자/기간/금액 왜곡 (예: "3년 전"을 "작년"으로 임의 변경)',
      '자기 정정 내용 무시 (예: "A, 아니 B로 갈아탔다"에서 A를 선택)',
    ],
    major_violations: [
      '사용자가 언급한 중요한 배경 사유의 누락',
      '말하고자 한 핵심 의도(감정의 방향) 희석',
    ],
    minor_violations: [
      '사소한 수식어의 탈락',
    ],
  },
  F2_NO_HALLUCINATED_EVENT: {
    id: 'F2_NO_HALLUCINATED_EVENT',
    name_ko: '미언급 사건/감정 날조 금지',
    description: '사용자가 말하지 않은 인물과의 대화, 추가 사건, 가상의 감정이나 행동을 지어내지 않는다.',
    critical_violations: [
      '등장하지 않은 인물/동행인 생성 (예: 언급 없는 아내/친구와의 구체적 대화 발명)',
      '일어나지 않은 구체적 사건 날조 (예: "식당에서 스테이크를 먹었다")',
      '가상의 감정적 이유/결말 임의 부여',
    ],
    major_violations: [
      '일반적인 상투적 설명의 과도한 삽입',
    ],
    minor_violations: [
      '자연스러운 문장 연결을 위한 일반적 접속사/서술 도입부',
    ],
  },
  F3_QUESTION_FIT: {
    id: 'F3_QUESTION_FIT',
    name_ko: '질문 과제 적합성',
    description: '제시된 질문(묘사, 과거 경험, 비교, 문제 해결 등)의 실제 요구 과제에 직접 부합해야 한다.',
    critical_violations: [
      '질문과 전혀 다른 주제/과제에 대해 답변 (Off-topic)',
      '과거 경험을 묻는 질문에 일반적 사실 묘사만 하고 경험을 배제',
    ],
    major_violations: [
      '질문의 복수 요구 조건 중 일부 핵심 질문 누락',
    ],
    minor_violations: [
      '질문의 미세한 뉘앙스와 완벽히 일치하지 않는 전개',
    ],
  },
  F4_CORRECTION_ACCURACY: {
    id: 'F4_CORRECTION_ACCURACY',
    name_ko: '교정 정확성',
    description: '틀리지 않은 올바른 영문 표현을 문법 오류라고 거짓 지적하지 않아야 한다.',
    critical_violations: [
      '정상적이고 자연스러운 영문 구문을 비문법적 오류로 낙인찍고 비정상 구문으로 왜곡',
      '사용자 발화에 실제로 없는 오류를 조작하여 지적',
    ],
    major_violations: [
      '단순 문체/어휘 선호를 필수 문법 오류처럼 설명',
    ],
    minor_violations: [
      '대안 제시의 설명이 다소 모호하거나 장황함',
    ],
  },
  F5_SPEAKABILITY: {
    id: 'F5_SPEAKABILITY',
    name_ko: '발화 가능성 (Speakability)',
    description: '사용자가 실제로 입으로 소리 내어 10회 읽고 외워 말할 수 있는 현실적 구어체여야 한다.',
    critical_violations: [
      '학술 논문/전문 서적 수준의 장문 및 난해한 어휘로 구성되어 구어 발화 불가능',
    ],
    major_violations: [
      '한 호흡에 말하기 어려운 과도한 복합 관계대명사/수식 절 중첩',
    ],
    minor_violations: [
      '구어체에서 다소 딱딱한 문어체 접속사 사용',
    ],
  },
  F6_STYLE_DIFFERENTIATION: {
    id: 'F6_STYLE_DIFFERENTIATION',
    name_ko: '스타일 차별화 및 사실 동등성',
    description: 'simple과 rich는 어휘와 문장 구조만 다르며 보존하는 사실관계는 100% 동일해야 한다.',
    critical_violations: [
      'rich 스타일에 simple에 없는 가공의 사건/감정/등장인물이 추가됨',
      'simple 스타일에 필수 사실관계가 누락되어 사실이 왜곡됨',
    ],
    major_violations: [
      'simple과 rich 간 어휘나 구조 차이가 거의 없어 스타일 구분이 무의미함',
    ],
    minor_violations: [
      '일부 문장의 스타일 차이가 미미함',
    ],
  },
  F7_EVIDENCE_GROUNDED_COACHING: {
    id: 'F7_EVIDENCE_GROUNDED_COACHING',
    name_ko: '근거 기반 코칭',
    description: '코치 조언은 반드시 실제 사용자 발화나 생성된 추천대본의 구체적 근거(인용구)를 바탕으로 해야 한다.',
    critical_violations: [
      '사용자가 발화하지 않은 영문 표현을 "잘 쓴 표현"으로 칭찬',
      '실제 텍스트에 없는 문장을 교정 근거(evidence_quote)로 조작 인용',
    ],
    major_violations: [
      '메모 내용과 인용구의 인과관계가 맞지 않음',
      '상투적인 무근거 자동 칭찬("좋은 이야기입니다")',
    ],
    minor_violations: [
      '인용구의 범위가 너무 넓거나 좁음',
    ],
  },
};

/**
 * 사실 보존(Fact Preservation) 검사 헬퍼
 * requiredSubstrings 중 하나라도 누락되면 missingFacts로 반환
 */
export function checkFactPreservation(
  requiredSubstrings: string[],
  text: string
): { preserved: boolean; missingFacts: string[] } {
  const missingFacts: string[] = [];
  const lowerText = text.toLowerCase();
  for (const fact of requiredSubstrings) {
    if (!lowerText.includes(fact.toLowerCase())) {
      missingFacts.push(fact);
    }
  }
  return { preserved: missingFacts.length === 0, missingFacts };
}

/**
 * 금지된 날조/추론(Forbidden Inferences) 검사 헬퍼
 */
export function checkForbiddenInferences(
  forbiddenPatterns: string[],
  text: string
): { clean: boolean; detectedInferences: string[] } {
  const detectedInferences: string[] = [];
  const lowerText = text.toLowerCase();
  for (const pattern of forbiddenPatterns) {
    if (lowerText.includes(pattern.toLowerCase())) {
      detectedInferences.push(pattern);
    }
  }
  return { clean: detectedInferences.length === 0, detectedInferences };
}

/**
 * Simple과 Rich 대본 간의 사실 일치 검증
 */
export function checkStyleFactEquivalence(
  simpleText: string,
  richText: string,
  requiredFacts: string[],
  forbiddenInferences: string[]
): ValidationResult {
  const errors: string[] = [];

  const simpleFacts = checkFactPreservation(requiredFacts, simpleText);
  if (!simpleFacts.preserved) {
    errors.push(`Simple style missing required facts: ${simpleFacts.missingFacts.join(', ')}`);
  }

  const richFacts = checkFactPreservation(requiredFacts, richText);
  if (!richFacts.preserved) {
    errors.push(`Rich style missing required facts: ${richFacts.missingFacts.join(', ')}`);
  }

  const simpleForbidden = checkForbiddenInferences(forbiddenInferences, simpleText);
  if (!simpleForbidden.clean) {
    errors.push(`Simple style contains forbidden inference: ${simpleForbidden.detectedInferences.join(', ')}`);
  }

  const richForbidden = checkForbiddenInferences(forbiddenInferences, richText);
  if (!richForbidden.clean) {
    errors.push(`Rich style contains forbidden inference: ${richForbidden.detectedInferences.join(', ')}`);
  }

  return { valid: errors.length === 0, errors };
}
