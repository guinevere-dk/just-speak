# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | TASK-017 |
| 지시서 경로 | [tasks/TASK-017.md](tasks/TASK-017.md) |
| 권장 모델 및 추론 수준 | **GPT-6.1 Sol / High** |
| 현재 상태 | READY |
| 지시서 작성 커밋 | 14b768061ba6e0b5bc5abbf8bc06dcad4fbbdca3 |
| 구현 커밋 | 대기 |
| 결과보고서 경로 | reports/TASK-017-RESULT.md (Codex 작성 예정) |
| ChatGPT 검토 결과 | **TASK-016 PASS (read-only short-root dry-run/공개 소스 계획·작은 합성 복제/기본 Node nested resolve 한정)** — 구현 `e628fc0491cf6eea28122ebc46160f1010df02d1`, 보고 `3ef508e67ac9ebfd51f1daef29124beac2540b46`, [최종 검토](tasks/TASK-016.md). TASK-001~015도 각각 명시 범위로 제한된 과거 PASS 유지. |
| 다음 작업 | TASK-017 — **짧은 임시 독립 복사본을 실제 만들고, 기존 표준 Gradle로 `:app:assembleDevLocal`→`:app:bundleDebug` 실 빌드·검증**. 테스트/문서만 반복하지 않음 |
| 기준 브랜치 | codex/isolated-learning-transfer |
| 갱신일 | 2026-11-01 (Asia/Seoul) |

## 2026-11-01 사용자 승인에 따른 변경

사용자가 '유일한 개발 폴더는 유지하고 짧은 임시 빌드 복사본에서 정상적인 Gradle 빌드와 AAB 검증을 진행하자'는 방향에 **"좋아. 그렇게 진행하자"**라고 동의했다. 이에 따라 **`C:\opbuild\myopic-<sourceSHA앞8>\`의 새 단일 임시 root 생성, 공개 tracked app source 및 기존 공개 로컬 node_modules 물리 복사, Gradle 무료 공개 의존성의 통제된 재취득, 키 없는 로컬 개발용 APK 및 디버그 AAB 빌드 시도**를 TASK-017의 명시 실행 범위로 갱신한다. 이 승인 범위를 예전 TASK-012~016의 dry-run-only 정지 상태와 혼동하지 않는다. **임시 폴더가 이미 있다면 기존 내용을 건드리지 않고 중단**한다.

원본 `C:\Users\Guiny\Documents\ChatGPT\just-speak`는 계속 유일한 소스 수정/커밋 기준. Git 제외 개인 DB/녹음/실 서명키/DPAPI/Firebase config, 과거 `ee29...` source-only candidate/기존 Android outputs·AAB, 공용 caches와 사용자 개인 자료를 복사·수정·삭제하지 않는다. 임시 root만 표준 Gradle/Metro/codegen 출력용으로 사용; `GRADLE_USER_HOME`, TEMP/TMP, Android user home 등을 새 root 내부로 지정하고 SDK는 기존 설치본 사용. Gradle 9.3.1/선언된 무료 공개 의존성의 제한된 다운로드는 새 root 캐시에 한정; SDK 설치/유료서비스/npm install 금지. 최근 `docs/WORKSPACE.md`의 중앙 정리로 공용 Gradle caches/wrapper distribution이 삭제되었을 가능성을 사전 고려.

`devLocal` = 별도 `com.justspeak.app.dev`, 인증·AI·구매 flag OFF의 디버그 개발판; `bundleDebug` = 서명된 Play 출시용이 아닌 디버그 AAB 가능성 검증. **실제 Play용 `internalPlayRelease` 1.1.9(88) ARM64 signed AAB는 여전히 제작/승인되지 않았다.** 기존 `scripts/buildAndroidPlayBundle.ps1`의 Build/VerifyConfig 차단은 무변경이며 Firebase/Play upload signing key·DPAPI/실 Play 업로드 및 게시/서비스 운영/실결제·RTDN·AI/고객 데이터 접근은 이번 승인이 아니다. 로컬 디버그 빌드가 실패하면 오류를 감추지 않고 blocker로 기록, 서명/보안 정책 우회 금지.

## 출시 NO-GO와 후속 승인

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false.** 실제 독립 unsigned/debug native 빌드가 성공하더라도 기존 Play 1.1.9(88) 출시 서명·인증/Firebase 경로, Play 구매·환불·RTDN·AI와 서버 새 코드의 Render 배포, 운영 전역 writer fence/독립 backup·키·고객/법률·개정 고지·미성년 구매·유료 탈퇴/보존 검증을 자동 통과시킬 수 없다. 개발 빌드 이후 **실제 Play signed AAB를 만들려면 서명키와 Firebase 입력의 별도 명시 승인**이 필요하다.

2026-10-31 Play 결제 계정 긴급 알림은 사용자 확인에 따라 SideClock 지급 처리와 관련된 별도 사안으로 분리, 매일 오픽 진행 P0로 반복 조사하지 않는다. 신규 매일 오픽 자체 결제 장애 증거가 생긴 경우에만 새로 판단한다.

**Codex는 최신 원격 fetch/ff-only로 `TASK-017.md` 확인 후 실제 로컬 임시 Gradle 빌드까지 지시된 범위만 수행**. 결과 성공/실패·공개 빌드 명령 및 artifact SHA를 `TASK-017-RESULT.md`, `TASK-017-VALIDATION.json`에 기록하고 원격 REPORT/CURRENT REVIEW 커밋·푸시. ChatGPT만 PASS/REWORK 및 이후 Play signed 빌드 승인 판단.
