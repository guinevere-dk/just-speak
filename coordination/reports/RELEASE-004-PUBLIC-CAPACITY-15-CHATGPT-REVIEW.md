# RELEASE-004-PUBLIC-CAPACITY-15 — ChatGPT 검토 (2026-11-10 KST)

- **판정: PASS / ISOLATED_MOCK_ASR_CANDIDATE_ONLY.** `PARSER_RUNTIME_NOT_PROVEN` 및 공개 출시 **NO-GO**는 그대로.
- Codex 구현 SHA `4948480cf79c318d1f5f636c77cc929ce0949018`; 최종 REVIEW SHA `8f3eaee7035f07a2bcdb3ede22c359c1a441b9e0`.
- 대조: [RESULT](RELEASE-004-PUBLIC-CAPACITY-15-RESULT.md), [VALIDATION](RELEASE-004-PUBLIC-CAPACITY-15-VALIDATION.json), 소스 6개 및 추가 시험/fixture, `8eb46ed2...` 대비 GitHub diff 11파일. ChatGPT 독립 로컬/CI 실행 **0회**, 해당 GitHub 커밋 combined status **검사 결과 없음**.

## 범위 내 수용

1. `accountAsrEvidence.ts`: 기존 byte/MIME/`ftyp` 위에 최상위 BMFF box 범위·중복 검사, 주입 mock 파서의 단일 `mp4a` track sample timing·chunk 범위·180초 초과·reported timer 과소신고를 거부한다. `BigInt` 계산과 원본/파서 복사본 SHA-256 비교, auth/cost/dispatch 단계 재검사가 있다. 실제 codec decode·OS 격리 효과를 주장하지 않는다.
2. `accountCostAuthority.ts`: ASR 비용 quote는 `MOCK_ASR_TIMELINE`과 고정된 `gpt-transcribe`만 받고 **허용 최대 180초 비용**을 선예약한다. 고객 권리 예약→비용 원장 reserve→claim→fake upstream 순서, 기존 무료3/유료5·15·30회권, maintenance, revoke/refund/retained 복구 경계를 보존한다.
3. `compareMockAsrUsage`는 공급자 사용량을 가장한 **주입 mock symbol**만 대조한다. 누락은 최대 예약액 유지, 불일치는 비용 attempt unknown/HOLD. 로그에는 음성·SHA·계정ID·원문을 포함하지 않는다.
4. Codex 최종 검증 보고: 서로 중복되지 않는 **16 suite / 391 PASS / 0 FAIL / 0 제외**, TS/workspace/diff 검사 exit0. 초회 타입·단언 실패, 중간 원인 미확정 exit1을 보고서/VALIDATION에서 숨기지 않았다.

## 핵심 미완료·위험 (운영 P0)

- [mockM4a helper](../../tests/helpers/mockM4a.ts)의 `moov` payload는 JSON이며 `mdat`는 dummy bytes다. 즉 테스트 입력은 **실제 AAC로 디코딩 가능한 M4A가 아니다.** `MockM4aParser`는 호출자가 제공하는 검사 결과를 신뢰하며, `NODE_ENV=test` 외에는 거부한다. 운영용 parser/runtime proof **0건**.
- `mediaRange`는 최상위 `ftyp/moov/mdat` 세 box만 허용하고 media chunk가 `mdat`를 빈 공간 없이 전부 덮어야 한다. 실제 녹음기에 흔한 다른 box·padding과의 호환성은 미검증이다. **실파일에 대한 가짜 성공 금지**. 표준상 유효한 파일이 실패할 가능성도 조사해야 한다.
- `usage.seconds===measured.audioSeconds`를 오차 없이 요구한다. 공식 공급자 응답의 반올림·타임스케일 차이가 실제로 있는지 모른다. 이번 mock에서는 불일치 시 HOLD로 안전하게 실패하지만 운영 성공 판정 계약으로 채택하려면 현실의 usage 응답 증거가 필요하다. usage는 선택 필드이고 실제 응답 **0건**이다.
- 180초 선예약은 **미검증 실제 파일에 대한 최대 재생 길이의 증명**이 아니다. 파일 용량만으로 180초를 보장하지 않으며, 현재 경로는 `PARSER_RUNTIME_NOT_PROVEN`으로 fail-closed되어야 한다.
- 실제 OpenAI Terra count/gpt-transcribe, tariff·사용자/승인·Play 정산/공급자 월 $15 cap, 운영 writer·RBAC·legacy 이관·Play checkout gate/미명시 product mode live 위험 미완료. 모의 비용 단위와 실제 달러 요율은 다른 개념이다.

## 의사결정·다음 작업

- 현재 CAPACITY-15의 **모의 계약 구현만 수용**. 제품 배포/실비용 사용 승인 절대 아님.
- **CAPACITY-16 / READY**: FFmpeg full decode 없이 검토 가능한 서버 M4A container parser 및 **실제 재생 가능한 비개인 합성 AAC corpus**에 대한 source/runtime 검증. 패키지·fixture 출처와 hash, 메모리/CPU 상한, 개발용 분리, box/track 호환성 및 optional usage 오차 계약을 입증한다. 환경 제약으로 진짜 fixture/parser를 실행하지 못하면 그 구간만 BLOCKED로 명시하고 mock 수치로 합격시키지 않는다.
- 기존 앱88·runner·사용자 녹음·키/P12/DPAPI/Firebase/운영 DB/Play/Render·기기·캐시 보존. 실 OpenAI·실결제·빌드·AAB/서명·배포0.
- **PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false**, signed AAB 0/1·release graph 0/1 미소진, TASK-026/028·Track B HOLD.
