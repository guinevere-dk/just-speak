# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 작업 ID | TASK-016 |
| 지시서 경로 | [tasks/TASK-016.md](tasks/TASK-016.md) |
| 권장 모델 및 추론 수준 | GPT-6 Astra / High (TASK-016 과거 실행 권장) |
| 현재 상태 | PASS |
| 기준 작업 커밋 | 3e157db0d9f4820c5397b320e418681cd6abd0a6 |
| 구현 커밋 | e628fc0491cf6eea28122ebc46160f1010df02d1 |
| 결과보고서 경로 | [reports/TASK-016-RESULT.md](reports/TASK-016-RESULT.md) |
| ChatGPT 검토 결과 | **TASK-016 PASS (read-only short-root dry-run/공개 source inventory·작은 합성 파일 복제와 Node 기본 중첩 resolve만)**. 구현 `e628fc0491cf6eea28122ebc46160f1010df02d1`, 보고 `3ef508e67ac9ebfd51f1daef29124beac2540b46`, [ChatGPT 최종 검토](tasks/TASK-016.md). TASK-001~015의 과거 PASS는 각각 명시 범위로 제한. |
| 다음 단계 | **NEEDS_EXPLICIT_PATH_AND_COPY_APPROVAL / STOP** — TASK-017 **미생성**, Codex 실행할 READY/REWORK 없음 |
| 다음 작업 권장 모델 | **GPT-6.1 Sol / High (일반 코드·사전검사 기본)**; 경량 문서/UI/단순 회귀는 Medium 가능. **Astra/Ultra는 결제·영속 데이터 migration/고위험 native signing/운영 rollback에 선택적 사용** |
| 기준 브랜치 | codex/isolated-learning-transfer |
| 갱신일 | 2026-11-01 (Asia/Seoul) |

## TASK-016 검토 요약

이번 새 검사 `scripts/androidPlayShortWorkspacePlan.cjs`는 실 외부 경로를 stat/realpath/mkdir/복사하지 않고 **계획 문자열만** 검증, 다른 옵션은 reject. `androidPlayIsolatedWorkspace.cjs`는 기존 guarded Git reader를 활용한 `inspectPublicSource` read-only export만 추가. 실제 canonical repo dry-run 기본/명시 2개는 source **473**, 공개 asset whitelist **10**의 기록 및 복사0개, 만들거나 예약한 candidate0; `--execute` 거부1. 합성 새 ignored fixture에서 4파일 O_EXCL 물리 복제/원본 보존·실 Node 중첩 `require.resolve(plugin,{paths:[require.resolve(rn)]})`의 내부 경로와 부모 fallback 반례 시험. **6 고유 Jest 파일/230 PASS/0 FAIL/0 SKIP**, 최종 `tsc`/workspace/syntax PASS는 Codex 현지 실행/증거 기준으로 검토; 이전 TASK-014 역사 583을 가산하지 않음.

TASK-016 보고 이후 별도 두 커밋이 **`AGENTS.md`, `docs/WORKSPACE.md`**를 수정해 원격 HEAD가 보고 commit보다 2개 앞서 있었다. 본 검토는 이 독립 변경을 TASK-016 구현 결과로 착각하거나 덮어쓰지 않음. 향후 Codex는 새로운 원격 HEAD와 현 AGENTS 내용/모델 지침을 먼저 확인하고 승인된 차기 TASK가 있을 때만 실행.

## SideClock 알림 및 매일 오픽 P0 분리

사용자 직접 확인: 2026-10-31의 결제 계정 관련 Play 알림은 **SideClock 지급 처리 사안**으로 사용자가 별도 관리한다. 매일 오픽 P0에 포함/추적·무단 조회하지 않음. 이 구분은 매일 오픽의 실제 Google Play Billing E2E 검증 완료를 의미하지 않는다.

계속 미확인: 개인정보 개정 시행일/기존 Alpha87 고지·미성년/유료 탈퇴·잔여 횟수/법적 보존, 실제 Firebase 승인 입력·ARM64 Play signed AAB/기기·versionCode88 실사용 확인, 매일 오픽 자체 구매·RTDN·AI/환불, Render 현행 Live 구코드와 최신 소스 격차/목표 Linux Node24.22.1·전체 writer fence/독립 backup·같은 키/외부 구매·삭제 watermark/격리 복원.

## 다음 독립 승인

TASK-015/016에서 선정한 **원본 저장소 바깥의 짧은 물리 작업공간**은 아직 가짜 경로 모델만 있고 실제 위치·승인된 복제 manifest/한도가 없음. 사용자가 구체적인 새 root(예: **`C:\opbuild\myopic`는 예시이며 생성·권한 확인 전**)와 복제하려는 공개 Git 소스 및 공개 설치 dependency의 범위를 승인할 경우 새 TASK-017 지시서를 작성하되, 파일별 provenance/hash·민감 경계/디스크 용량·기존 파일/캐시 보호를 검증하지 못하면 **실물 복제는 fail-closed 중단**. 외부 root 소유자 동의만으로 전체 node_modules 복제/Gradle/native/키·Firebase/서명·Play/운영 작업을 자동 승인하지 않음.

**BLOCKED_DEPENDENCY_ISOLATION / BLOCKED_NATIVE_ISOLATION / NO_GO_SIGNING_WRAPPER / SIGNED_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false.** 기존 `buildAndroidPlayBundle.ps1` Build/VerifyConfig 차단 유지. `coordination/PROTOCOL.md`에 따라 현재 TASK PASS 이후 구체적 승인/새 READY 없이 Codex 작업을 시작하지 말 것.
