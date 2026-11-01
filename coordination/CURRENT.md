# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | TASK-016 |
| 지시서 경로 | [tasks/TASK-016.md](tasks/TASK-016.md) |
| 권장 모델 및 추론 수준 | GPT-6 Astra / High |
| 현재 상태 | REVIEW |
| 기준 작업 커밋 | 3e157db0d9f4820c5397b320e418681cd6abd0a6 |
| 구현 커밋 | `e628fc0491cf6eea28122ebc46160f1010df02d1` |
| 결과보고서 경로 | [reports/TASK-016-RESULT.md](reports/TASK-016-RESULT.md) |
| ChatGPT 검토 결과 | **TASK-015 PASS (A/B/C 빌드 경로·경로 모델·owner gates의 정적 설계 검토 한정)**. 설계 `849ea2b1f0b250c37d349c5577bfdfa5fe6336fa`, 보고 `92d079817b038e462e909b66216066d67c4cc017`, [최종 검토/사용자 정정](tasks/TASK-015.md). TASK-001~014의 개별 로컬/합성/읽기 감사 PASS는 각 한정 범위 유지. |
| 다음 작업 | TASK-016 ChatGPT 검토 및 명시적 경로·복제 승인 대기; TASK-017 미시작 |
| 기준 브랜치 | codex/isolated-learning-transfer |
| 갱신일 | 2026-11-01 (Asia/Seoul) |

## 사용자 확인으로 분리한 SideClock 알림

2026-10-31 Play Console에 보인 결제 계정 긴급 알림은 **사용자가 SideClock 관련 별도 처리 사안이라고 확인**했다. 따라서 **그 특정 알림을 매일 오픽 개발/이번 TASK의 출시 P0로 반복 거론하거나 경고 세부 내용을 임의 조회하지 않는다**. [TASK-015-OWNER-GATES 후속 정정](reports/TASK-015-OWNER-GATES.md)이 2026-10-31의 원인 불명 관찰보다 최신 분류다. 매일 오픽 자체의 매출/구매/계정 제한이 **새로 실제 확인되는 경우**에만 새로운 문제로 별도 취급한다. 이 확인은 실제 Play 결제 E2E 검증과 무관하다.

## TASK-015 기술 결론 / TASK-016 범위

A: 원본 repository 밖에서 표준 Expo/RN/Gradle module semantics를 유지할 **짧은 별도 물리 작업공간**이 가장 유력한 설계. TASK-015의 가짜 예시 기준 기존 prefix에서 106자 절감과 기존 긴 경로603건 중 최소600 개선 가능성은 *정적 모델일 뿐*, 실제 long path/native 성공 증거가 아니다. 473개 공개 Git source 복제 후보 `ee29...`는 TASK-013 보존용 일회성 증거로 재사용/변경/삭제 금지. TASK-014 의존성 검증은 metadata/synthetic guard만 PASS; 실제 file SHA provenance/전체 closure·Node/Gradle nested `require.resolve({paths})` 호환·Android SDK/JDK/Gradle cache/OS writes 미검증이다.

**TASK-016 최초 READY 범위(이하 원지시 보존)**: Codex는 `AGENTS.md`, `PROTOCOL.md`, `TASK-016.md`를 읽고 최신 Git 원격 fetch/ff-only 동기화 뒤 지정 scope만 실행한다. 기존 프로젝트의 **Git 추적 공개 소스·정적 경로 계산/코드 작성** 및 새로운 Git 제외 `artifacts/task-016-*` 내 작은 합성 source/dependency와 표준 Node resolution 실험만 허용. 실제 새 **외부** short-root 생성·앱 소스473개/실 설치 node_modules/Gradle cache 물리 복제·네이티브 Gradle/devLocal·signed ARM64 AAB/키/Firebase/Play upload·운영 변경/실거래/실계정/유료 AI/삭제·실기기 접근 **모두 금지**. 사용자의 '진행'은 이러한 별도 위험작업에 대한 포괄 승인이 아님.

## 남은 매일 오픽 고유 P0

개인정보 개정 시행일(현재 source 2026-10-19)·기존 Alpha87 사용자 고지/미성년 구매·유료 탈퇴/잔여횟수·법적 보존의 실제 제품/법률 판단, **실제 signed ARM64 AAB와 승인된 Firebase client/서명키 사용**, 업로드 직전 versionCode 88 재확인, 실제 Play 구매/환불/RTDN·AI E2E, Render 현행 Live의 구코드와 신규 코드 배포 격차·목표 Linux Node24.22.1·전체 writer fence/독립 암호화 backup/동일 키/외부 구매·환불·삭제 watermark·격리 복원. 기술 dry-run을 완료해도 `PRODUCTION_GO`가 될 수 없다.

**BLOCKED_DEPENDENCY_ISOLATION / BLOCKED_NATIVE_ISOLATION / NO_GO_SIGNING_WRAPPER / SIGNED_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false**. 기존 `buildAndroidPlayBundle.ps1`의 `Build/VerifyConfig`는 계속 차단.

Codex는 실제 구현 commit 후 보고서/`coordination/CURRENT.md`를 **REVIEW**로 별도 commit/일반 push하여 SHA 확인한다. 최종 PASS/REWORK 및 다음 TASK는 ChatGPT만 결정한다.

## TASK-016 Codex 제출 — REVIEW

읽기 전용 short-root plan과 테스트 전용 합성4파일 복제·표준 Node 중첩 resolve를 구현했다. 실제 canonical repo 기본/명시 dry-run2회 성공(source473/asset10 계획 정보), execute 거부1회. 실 외부 경로 생성·예약·복제0, 이전 후보 접근0, native/서명0. 기존 안전 Git reader에 read-only export만 추가했고 새 custom hook/Gradle 엔진은 없다.

최종 신규35+기존핵심195 = **6파일230 PASS/0 FAIL/0 SKIP**, TypeScript/workspace/syntax/diff 통과. 최초 NODE_ENV 타입 오류와 초기 tsc 실패는 보완 재실행으로 대체했으며 과거583개와 합산하지 않았다. 세부 근거는 [결과보고서](reports/TASK-016-RESULT.md), [계약](reports/TASK-016-SHORT-ROOT-CONTRACT.md), [승인 항목](reports/TASK-016-OWNER-ACTION.md), [검증](reports/TASK-016-TESTS.json)에 있다.

**NEXT_STEP_KIND=NEEDS_EXPLICIT_PATH_AND_COPY_APPROVAL**. 실제 경로와 정확한 공개 manifest·출처·한도 승인 전 복제 불가. 실 Gradle/SDK/native/Firebase/서명/Play/운영 단계는 별도 승인이다. TASK-016은 ChatGPT 미검토이며 기존 제한 PASS와 SideClock 정정을 유지한다. 다음 TASK-017 미시작, 모든 출시 GO=false.
