# RELEASE-004-PUBLIC-CAPACITY-16 — ChatGPT 검토 (2026-11-11 KST)

- **판정: PASS / TEST_ONLY_REAL_M4A_CONTAINER_CANDIDATE, 단 RUNTIME_PARTIAL.** 실제 운영 파서 승인·공급자 계량 승인·출시 승인이 아니다.
- Codex 구현 `49e2b85e3406a9df75e689c238d5cdaee429c1c7`; CAP16 제출 원격 SHA `2886972c345a0384daaa8db029e80416cb6401a0`.
- 검토 근거: [CAP16 RESULT](RELEASE-004-PUBLIC-CAPACITY-16-RESULT.md), [VALIDATION](RELEASE-004-PUBLIC-CAPACITY-16-VALIDATION.json), 실제 `m4aContainer.ts`, `accountAsrEvidence.ts`, `accountCostAuthority.ts`, 관련 테스트 및 합성 fixture 생성·영수증, CAP15 대비 변경 파일. GitHub 브랜치와 제출 SHA 일치. ChatGPT 독립 로컬 테스트/CI **0회**; 해당 제출의 GitHub combined CI status에 독립 검사 내역 없음.

## 이번에 수용하는 범위

1. 테스트 환경에 한정된 nested ISO BMFF/AAC-LC 컨테이너 파서가 추가됐다. `stts`/sample count, `stsz`/`stsc`/`stco`/`co64`, `mdat` 바이트 범위, 시간 상한과 음성 track/codec 조건을 교차 검사한다. 미지원 구조는 fail-closed하며 실제 서비스에서는 `NODE_ENV=test` guard로 거부한다.
2. 새 3,176-byte 비개인 440Hz/250ms 합성 M4A (`d386b1035e258ef55015ad2577f08799ee3e14a04386059bdd78ed631bc22c61`)의 FFprobe 구조 검사 및 FFmpeg AAC→PCM 디코딩 exit0을 보고했다. 생성과 디코딩은 동일 FFmpeg 8.1.1 배포 계열이며 독립된 두 codec 구현 검증은 아니다. 기존 도구 실행파일 SHA는 **로컬 관측**이지 배포자 무결성 인증이 아니다.
3. 원본 전송 바이트 SHA 결속, 고객 권리 예약→180초 비용 선예약→claim→fake ASR, 비용 mismatch HOLD, replay/삭제·환불·maintenance 보호를 테스트 경로에서 유지했다. 실 공급자 호출은 0건이다.
4. 최종 검증 **17 suite/469 PASS/0 FAIL/0 제외**, TypeScript/workspace/diff exit0은 Codex 보고 및 정규화 증거와 합치한다. 초기 타입/테스트 정책 실패를 별도로 보존했다.

## 운영에 적용하기 전 해결해야 할 P0

- **화면 타이머와 음원 시간의 계약이 틀릴 수 있다.** 동일 fixture에서 합성 source **250ms**, M4A `stts` **271.333ms**, 디코딩 PCM **277.333ms**. 현행 `reportedMs >= measuredMs` 검사는 250ms 정상 입력을 거부한다. `duration_ms`는 신뢰되지 않는 UI 관측값이고, 비용/180초 권위가 될 수 없다. 임의 `±N`을 만들거나 파일 시간을 앱 타이머로 대체하는 수정도 불허한다.
- **컨테이너 검사 ≠ 코덱 payload 검증.** 테스트는 `mdat` payload 변조를 sample table이 잡지 못할 수 있음을 재현했다. 악의적인 AAC·실제 Android 인코더의 edit list/metadata·장시간/비표준 AAC가 안전하거나 호환된다는 증거는 없다.
- 동기 파서의 16MiB/512 box/65,536 sample 제한은 코드 상한일 뿐 악성 입력에 대한 OS 수준 CPU 선점·격리 증명이 아니다. 실 OpenAI `gpt-transcribe`의 `usage.seconds`, 반올림·청구, Terra 계수/schema·요율, 실제 프로젝트 상한·운영 owner/key/RBAC, legacy-live 기본값과 Play 체크아웃 전 차단은 전부 미검증이다.
- 469건은 mock과 합성 fixture 회귀이지 실제 모바일/공급자/운영/Play 통합 PASS가 아니다. 실제 M4A parser·실 공급자 계량 및 기능 ON, AAB/릴리스는 허용하지 않는다.

## 결정·다음 작업

- **CAPACITY-16의 test-only 후보만 수용.** 합성 AAC 한 개의 디코딩 PASS를 실 사용자 녹음·ASR 사용량·비용 정확성 보증으로 승격하지 않는다.
- **CAPACITY-17 / READY:** 클라이언트 화면 타이머·완료된 녹음 파일·서버 시간 검증·180초 예약의 **권위 분리**를 소스에서 추적하고 정상 타이머 과소신고를 안전하게 처리하는 최소 test-only 계약/회귀를 구현한다. 추가 임의 parser 확장보다 재현된 오거부와 실제 입력 계약에 집중. 실기기/실 공급자 검증을 위한 별도 승인 관문·증거 목록을 제출하되 이번에 실행하지 않는다.
- 기존 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 기존 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf`, 키·사용자 파일·기기·운영 DB/Play/Render·기존 캐시·08 후보 보존. 운영 호출·빌드/서명/배포 0회.
- **PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false**, signed AAB 0/1·release graph 0/1 미소진, TASK-026/028·Track B HOLD.
