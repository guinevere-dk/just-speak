# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 TASK | **TASK-024** |
| 상태 | **READY — Codex 실행 대기** |
| 지시서 | [tasks/TASK-024.md](tasks/TASK-024.md) |
| 권장 모델·추론 | **GPT-6.1 Sol / High** |
| 브랜치 | `codex/isolated-learning-transfer` |
| TASK-023 구현 | `71c0d59b2d5535fdad6479581f73f4995f1d0b63` |
| 직전 REVIEW HEAD | `1cd4c029f4a7b52a458a781b9e6ac0ce9439dcde` |
| ChatGPT TASK-023 검토 | **PASS (선택 공개 파일 SHA manifest 생성·검증 한정)**; 전체 `BLOCKED_INPUT_CLOSURE` |
| TASK-024 결과 | `reports/TASK-024-RESULT.md` 미제출 |
| 갱신일 | 2026-11-01 (Asia/Seoul) |

## TASK-023 검토 근거

- [RESULT](reports/TASK-023-RESULT.md) · [PUBLIC-MANIFEST](reports/TASK-023-PUBLIC-MANIFEST.md) · [VALIDATION](reports/TASK-023-VALIDATION.json)
- 선택 공개 파일 **14,862개/157,700,428bytes**를 파일별 SHA256 검증. SHA manifest `951c9a1e7d047269a445e78d09d7c57c60e52a9158ac24de3e88d6d892b645a5`, ignored `artifacts/task-023-manifest-01/actual/public-manifest.json`. 구현 commit SHA를 기준으로 검사한 기록. 원격 보고 후 HEAD 변화는 다음 빌드의 input pin을 자동 보장하지 않음.
- 17 Jest PASS/0 FAIL/1 SKIP, workspace/tsc/syntax/diff PASS 보고. 선택 helper는 read-only, `externalStageAllowed=false` 유지. ChatGPT가 원격 GitHub code/evidence를 검토했으며 Windows 로컬 source bytes를 직접 재해시한 것은 아님.
- `CMakeLists.txt`, vector-icons Fonts/일부 npm images 등 **5,920개 거부 공개 후보** 중 잠재 Android 필수 입력 존재. `PUBLIC_MANIFEST_PREPARED_RUNTIME_GATES_OPEN`은 전체 closure/실제 Play upload 승인 아님.

## TASK-024 READY 실행

1. `AGENTS.md`, `coordination/PROTOCOL.md`, 이 문서와 [TASK-024](tasks/TASK-024.md)를 읽고 clean fetch/ff-only 및 `npm run workspace:check`.
2. Android native CMake/Metro asset 정적 필수 공개 파일의 exact allowlist와 최소 부정 검증, 새 전체 파일별 SHA manifest 재계산. 동적 부족은 RUNTIME_UNVERIFIED로 남기고 정리.
3. `reports/TASK-024-ANDROID-INPUT-GAPS.md` / `TASK-024-RESULT.md` 및 CURRENT **REVIEW**를 separate report commit·push 후 중단. 후속 실제 Debug 빌드/외부 staging은 **명시적인 owner 별도 승인**을 요구.

## 배포·개인정보 보호

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH 유지.** 실제 external stage·Gradle·native/Hermes/Metro·key/DPAPI/Firebase·Play upload/실거래·Render·고객 DB/녹음·기기 접근 금지. Android·Google 정책/법률·versionCode88·운영 writer fence/독립 backup/구매·삭제 watermark 별도 P0.
