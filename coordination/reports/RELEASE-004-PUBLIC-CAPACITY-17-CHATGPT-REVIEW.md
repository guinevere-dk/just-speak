# RELEASE-004-PUBLIC-CAPACITY-17 — ChatGPT 검토 (2026-11-11 KST)

- **판정: PASS / TEST_ONLY_TIMER_AUTHORITY_SEPARATION. 운영 증거는 PARTIAL, 출시 HOLD.**
- Codex 구현 `7e91e3c1c987313a977f732f2ce4ebd93994b2b4`; 원격 최종 REVIEW `3a4c0dd55d0b093682b424aafc5de1b85d2756b8`.
- 근거: [RESULT](RELEASE-004-PUBLIC-CAPACITY-17-RESULT.md), [VALIDATION](RELEASE-004-PUBLIC-CAPACITY-17-VALIDATION.json), CAP16 대비 코드·시험 변경 4파일, `CURRENT.md`. GitHub 원격 브랜치 HEAD 일치, combined commit status에 독립 CI 증거 없음. ChatGPT 로컬 재실행/실기기/공급자 API 호출 **0회**.

## 범위 내 수용

1. `accountAsrEvidence.ts`의 `measureAccountAsr`에서 `reportedMs >= containerSeconds` 직접 비교를 제거했다. `duration_ms`는 양의 safe integer 관측값으로만 확인하며 비용·180초 길이의 권위가 아니다. 바이트 SHA·hint binding, 파서 copy 대조, `NODE_ENV=test` fail-closed는 보존했다.
2. 원본 CAP16 합성 AAC 파일의 source 250ms와 M4A stts 271.333ms 차이로 인한 정상 오거부가 test-only 후보에서 해결됐다. 반대로 UI 1ms + 약180초 컨테이너도 180초를 선예약하고, 진짜 180초 초과 sample/frame 상한은 fake upstream 이전 거부한다.
3. 계정 권리→비용 예약→claim→fake ASR, daily/monthly cap, 동일 SHA/retained replay/PENDING, 탈퇴·환불·maintenance·취소·timeout 및 mock usage 불일치 HOLD를 보존했다. 운영 `m4aContainer.ts`, `accountCostAuthority.ts`, 모바일, 공급자 adapter 및 공개 live 우회 차단은 변경하지 않았다.
4. Codex 정규화 결과는 17 suite / **508 PASS, FAIL 0·제외 0**, TypeScript/workspace/diff exit0. 초회 123 PASS / 3 FAIL 및 선택 재현 4 PASS/54 제외는 최종 수치에 합산하지 않았고 원인을 명시했다.

## 검토상 남은 안전·호환 P0

- **508건은 같은 합성 AAC corpus와 mock HTTP/SQLite 검증**이다. 실제 Galaxy Flip5/Android `MediaRecorder`의 출력 편집 목록·코덱 priming, 실 gpt-transcribe 사용량/청구·Terra count/schema, 운영 데이터·키·owner·cap/RBAC는 여전히 0건. 재활용된 FFmpeg 영수증을 이번 독립 디코딩으로 중복 계산하지 않는다.
- `mdat` 안의 AAC payload 손상이 구조 검사를 통과해 fake upstream까지 갈 수 있다는 실패 한계가 명시되어 있다. 컨테이너 `stts`만으로 실제 디코딩 시간·공급자 비용을 확정할 수 없다.
- 합법적인 Android encoder output이 edit list/metadata로 현재 제한 파서에서 거부될 수 있다. 아주 큰 양의 safe integer UI hint도 허용되므로 향후 운영 전 표시·저장·telemetry 소비자가 이를 과금 또는 품질 진실로 재해석하지 않아야 한다. legacy `LiveCallLedger`가 client duration을 기록하는 경로는 남아 있다.
- [OpenAI 공식 gpt-transcribe 모델](https://developers.openai.com/api/docs/models/gpt-transcribe)에는 오디오 분당 `$0.0045`가 표시되고, [전사 API](https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create)는 `usage`를 선택 필드로 정의하며 duration type은 `seconds`를 사용한다. **실제 응답 반올림 규칙·청구액과 컨테이너 시간의 일치 증거는 없다.** 모의 `seconds===measured`를 실 공급자 운영 승인으로 승격하면 안 된다.
- [공식 지출 한도](https://developers.openai.com/api/docs/guides/spend-limits): **알림은 API 요청을 중단하지 않는다.** 프로젝트/조직에 `Enforce a hard limit`가 적용됐는지 별도 증거 필요; 활성화되어도 적용은 즉시 보장되지 않는다. 기존 월 $15 경고 설정만으로 hard stop을 선언하지 않는다.

## 의사결정·다음 작업

- CAP17 최소 변경은 수용한다. `NODE_ENV=test` 밖 운영 활성화, 실제 ASR 과금 신뢰, Play 판매·앱 배포 승인 **아님**.
- **CAPACITY-18 / READY — READ_ONLY_REALITY_GATE_PREFLIGHT_ONLY**. 신규 mock 시험을 무한 확대하지 않고, 실제 비개인 Android AAC 두 자료와 실제 gpt-transcribe 최소 실험에 필요한 **원본/계정 분리·프로젝트 hard cap·입력 바이트/usage 관측·권한 승인**의 진입 증거와 누락 항목을 정리한다. 증거가 없으면 `OWNER_INPUT_REQUIRED` / BLOCKED로 명확히 종료. 이 TASK는 외부 호출이나 녹음·기기 변경을 승인하지 않는다.
- 사용자·기기·키/서명·Firebase/운영 DB·Play/Render·기존 앱88/runner/server/08 후보와 캐시 보존. 실 OpenAI·실 Android 녹음/빌드·실결제/배포 0. **PRODUCTION_NO_GO / PUBLIC_COST_CLOSURE=false / AAB_READY=false**; signed AAB0/1·release graph0/1 미소진, TASK-026/028·Track B HOLD.
