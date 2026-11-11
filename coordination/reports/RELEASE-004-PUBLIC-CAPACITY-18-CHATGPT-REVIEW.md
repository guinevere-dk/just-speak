# RELEASE-004-PUBLIC-CAPACITY-18 — ChatGPT 검토 (2026-11-11 KST)

- **판정: PASS / PREFLIGHT_DOCUMENTATION_ONLY; 실제 시험은 OWNER_INPUT_REQUIRED / BLOCKED.**
- Codex 제출 원격 SHA `d1e5f0b10538737222c67316a2d73f8abfbd761f`, 기준 `cf048a60fa64ba6dfc33e1b7b1bf1a9df93c5efa`.
- 근거: [CAP18 RESULT](RELEASE-004-PUBLIC-CAPACITY-18-RESULT.md), [VALIDATION](RELEASE-004-PUBLIC-CAPACITY-18-VALIDATION.json), CURRENT 및 GitHub compare (문서3개만 변경). 제출 SHA와 브랜치 HEAD 동일. Codex workspace/diff/source link 검문 통과 보고, ChatGPT 독립 로컬 실행/CI **0회**; GitHub combined status 별도 검사 내역 없음.
- 이번에 **실제 Android 녹음/디코딩/기기 접속·OpenAI 호출/청구 조회·비밀키/운영 설정 열람·변경 0회**. 이전 CAP17의 508 PASS를 이번 신규 시험 결과로 재집계하지 않는다.

## 범위 내 수용

1. 실제 native `MediaRecorder`의 44.1kHz mono AAC/MPEG-4, pause 누적 시계·stop/fsync 및 UI 120ms polling과 서버 파일 sample timeline이 서로 다른 근거임을 정적 추적했다. 개인 음성 없이 확인해야 할 **A1 연속 1~3초**, **A2 pause/resume 포함 유효1~3초**의 원본/환경/해시·독립 PCM·edit list 검증 계약을 제시했다.
2. `m4aContainer.ts`/ASR test-only와 legacy live, `VERORY_PRODUCT_MODE` 미설정 guard, provider ambient key/URI fallback, 계정 권리·checkout 경로를 정적 분리했다. test-only 180초 cost reservation을 현재 운영 사용량·체크아웃 차단으로 과장하지 않았다.
3. 실 `gpt-transcribe` 최대2회(재시도0) 시험의 모델/endpoint/파일 SHA/usage/청구 측정·영속 attempt 슬롯·오류 즉시 중지 표를 마련했다. `$0.0045/min`에서 두 파일 최대180초씩은 계산상 **$0.027**이고 제안 envelope $0.05는 **정확한 실제 청구 hard cap 아님**을 명시했다.

## 실제 시험을 차단하는 사항

- **입력·승인 부재:** 비개인 Android 원본 A1/A2와 앱/환경/파일 SHA, 생성·보존 책임, 격리 QA 경계가 미제공이다. 기존 Flip5 QA 일반 승인만으로 개인 기기 녹음/기존 저장소 탐색을 새로 허용할 수 없다.
- **전용 계정·방어 증거 부재:** 시험 프로젝트 owner·최소권한 credential 안전 주입/폐기·다른 writer 부재·모델 접근·월 `Enforce a hard limit` 활성 여부/잔여액 UNKNOWN. [OpenAI 공식 spend limits](https://developers.openai.com/api/docs/guides/spend-limits)는 알림이 차단이 아니며 강제 한도에도 전파 지연을 명시한다.
- **호출수·정산 위험:** 기존 process-local 횟수 제한은 재시작/중복/timeout에도 총2회 호출을 보장하지 않는다. 실제 재시도0과 영속 attempt 선점 장치를 시험 전에 합성 검증해야 한다.
- **누락 사용량 처리:** 현재 mock `MISSING` usage는 최대 예약액을 유지하지만 자동 비용 `HOLD`와 동일하지 않다. 후속 실험 요구의 `missing/rounding/unknown HOLD`는 **아직 구현 검증되지 않았다**. 공식 [전사 API](https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create)에서 usage는 optional이고 `seconds`가 파일 stts와 정확히 동일하다는 보장은 없다.
- **운영 전체:** legacy live 기본 mode/key fallback, Terra schema/count/tariff, Play checkout·실 운영 cap/monitoring은 별개 P0. 두 파일과 두 호출이 PASS해도 공개 출시 승인 아님.

## 사용자로부터 필요한 세 가지 결정

1. **A1/A2 출처:** 이미 확보된 비개인 M4A 두 원본을 제공하거나, 승인된 **별도 빈 QA 환경**에서 새로 만드는 범위를 선택. 개인 음성·기존 파일 검색·개인 Fold8 제외. 생성/보관 위치·기간·책임자 지정.
2. **시험 프로젝트:** OpenAI 전용 비운영 프로젝트 owner가 `Enforce a hard limit` 상태/금액, 잔여액, 다른 호출 없음, 모델 제한 및 안전한 키 주입 경로를 **키 값 없이** 증명. 기존 $15 알림만으로는 불가.
3. **실 호출 범위:** 영속 총2회 제어의 별도 검증 및 위 증거를 확인한 후에만, 비개인 파일 2개로 `gpt-transcribe` 최대2회·자동 재시도0, 제안 $0.05 envelope/강제 한도 지연 위험을 **명시 승인**. 그 전 유료 호출 금지. 첫 오류/사용량 불확실 시 후속 호출 중단·원장 HOLD.

- **다음 CAPACITY-19 자동 발행 금지.** 사용자 입력이 도착한 후 증거·승인 범위에 맞춰 한정 실험용 별도 TASK를 작성한다. 구현/운영 연결을 추정으로 승인하지 않는다.
- 기능 OFF, **PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false**. signed AAB 0/1·release graph0/1 미소진, TASK-026/028·Track B HOLD. 앱88·runner·server frozen ref, 08 후보, 기존 캐시/키/운영 DB/기기 데이터 보호.
