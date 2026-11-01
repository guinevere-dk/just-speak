# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 TASK | **TASK-026** |
| 상태 | **REWORK — 승인 부모 C:\b 소유자 준비 대기 / 실행기 미완성** |
| 지시서 | [TASK-026 REWORK](tasks/TASK-026.md) |
| 보고서 | [TASK-026 RESULT](reports/TASK-026-RESULT.md) · [VALIDATION](reports/TASK-026-VALIDATION.json) |
| 사용자 기존 승인 | [AUTHORIZATION](reports/TASK-026-AUTHORIZATION.md) — PUBLIC staging1회 + Debug1회 (미소진) |
| 권장 모델·추론 | **GPT-6.1 Sol / High** |
| 브랜치 | codex/isolated-learning-transfer |
| 구현 | fe9436a8066fd80a8e56ddb08c26e81b52aafdb5 — read-only parent precheck만 구현 |
| 보고 HEAD | b745b959f0fe51d174671b3647c0c392c3f00461 |
| ChatGPT 판정 | **REWORK** — 사전 STOP 자체는 적절, 실제 한정 copier·Debug executor 미구현 |
| 실물 공개 복사 | **0회 / 0파일 / 0bytes** |
| 실제 Gradle/Debug key | **0회 / 0개** |
| 갱신 | 2026-11-01 Asia/Seoul |

## 해소할 blocker — C:\b

- 사용자가 **자기 Windows PC에서 빈 C:\b 폴더만 직접 생성**한다. 승인 root의 leaf **C:\b\t025-a217d7f-f240a08d는 만들지 않는다.**
- 현재 지시로 Codex가 C:\b를 임의 생성/권한 수정할 수 없다. 사용자 준비 전 외부 root·복사·Gradle 실행 금지.
- 일반 권한 PowerShell: New-Item -ItemType Directory -Path 'C:\b' -ErrorAction Stop. 이미 존재하거나 접근 거부면 덮어쓰기/권한 상승 없이 상황 보고.
- 소유자 준비 후 Codex는 **동일 TASK-026 REWORK**를 ff-only 동기화하여 처리. 새 task가 아님.

## Codex 재작업 목표

1. AGENTS.md/PROTOCOL/CURRENT/TASK-026 최종 REWORK 섹션, 승인 기록, TASK-026 RESULT 확인. workspace:check 및 clean fetch/ff-only.
2. 부모 경로가 정상이어도 항상 BLOCKED가 되는 read-only precheck만 반복하지 말고, **실제 one-shot public copier/Debug runner 구현 + focused negative tests**를 마친다. 기존 stageFixture fixture-only와 Play signing NO_GO는 유지한다.
3. clean 구현 commit과 승인 원본14,918개 bytes/SHA/lock/policy 재확인, exact leaf 원자 claim/Windows ACL·reparse·출력/원본 write 격리 확인 시에만 **공개 파일 물리 복사 최대1회**. 신규 승인 경로/내용/파일 추가·다운로드 없음.
4. staging PASS + 기존 offline 도구 가용/격리 PASS 시에만 **:app:bundleDebug 최대1회**. 이전 AAB/캐시 재활용·디버그 실패 자동 재시도/다운로드 금지.
5. 실제 복사·빌드 횟수와 결과 증거·SKIP·남은 blocker를 RESULT/CURRENT REVIEW 보고 및 별도 commit으로 push 후 중단. PASS 여부는 ChatGPT가 판정.

## 배포 경계

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.** Play internalPlayRelease/업로드 키·Firebase/고객 DB/음성·운영·실거래·스토어 게시 미승인.
