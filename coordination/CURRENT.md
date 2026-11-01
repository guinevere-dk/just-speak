# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| 현재 TASK | **TASK-026 — REWORK** |
| 상태 | **추가 승인 완료 — Windows synthetic native 최대1회 + 검증된 PUBLIC Gradle cache 독립복사 최대1회 (조건부)** |
| 권장 모델·추론 | **GPT-6 Astra / Ultra** (Win32 제한 토큰/Job), 캐시 manifest/일반 분석은 GPT-6.1 Sol / High 가능 |
| 지시서 | [TASK-026 REWORK](tasks/TASK-026.md) 가장 마지막 2026-11-01 추가 승인 섹션 |
| **신규 사용자 승인** | [TASK-026-ADDITIONAL-AUTHORIZATION](reports/TASK-026-ADDITIONAL-AUTHORIZATION.md) |
| 기존 승인 | [앱 PUBLIC 복사1회 + Debug1회](reports/TASK-026-AUTHORIZATION.md) · [C:\b 한정 ACL](reports/TASK-026-ACL-AUTHORIZATION.md) |
| 구현 기준 | cfc4e3e7c69d2b3ae9c95dbf3eb3af4242d3b79f |
| 이전 REVIEW | e9adf5e1b037cd88bf969af2ee3188dc1ddcffc7 |
| 보고 | [TASK-026-RESULT](reports/TASK-026-RESULT.md) · [OFFLINE-FEASIBILITY](reports/TASK-026-OFFLINE-FEASIBILITY.md) · [VALIDATION](reports/TASK-026-VALIDATION.json) |
| 앱 PUBLIC 고정 | **14,918파일 / 157,969,783바이트**; 기존 파일별 sha/1GiB cap 유지 |
| 신규 Gradle cache 별도 승인 | **최대2,321파일 / 958,013,303바이트**; TASK-018 보존 공개 distribution314·files-2.1 1324·metadata683만 |
| Native 실행 새 승인 | **fresh synthetic Windows restricted child 최대1회**; 과거 실패2회는 이미 소진 |
| 실제 C:\b ACL / 승인 앱복사 / 캐시복사 / Gradle / Debug key | **0 / 0 / 0 / 0 / 0** |
| 기존 테스트 | **70 PASS · 0 FAIL · 3 SKIP**, 실제 native fixture 2 FAIL(0xC0000142) 별도 |
| 갱신일 | 2026-11-01 Asia/Seoul |

## TASK-026 REWORK 실행 순서

1. AGENTS.md, PROTOCOL, CURRENT, TASK-026의 **마지막 승인 추가 섹션**, 세 승인서 및 최신 RESULT/OFFLINE-FEASIBILITY 확인. clean fetch/ff-only/workspace:check.
2. native CREATE_NO_WINDOW/stdio/token/Job 가설을 기존 보안 보호를 유지한 채 최소 수정하고, 이전 native2회와 별도인 **새 synthetic fixture 최대1회**만 실제 검증. 실패하면 여기서 STOP, 실제 외부 ACL/복사/Gradle 0 유지.
3. TASK-018 보존 Gradle cache 세 subtree의 실제 전체 file SHA·size/public provenance·민감 metadata를 읽기 전용으로 검증해 **별도 ignored 승인 cache manifest/digest** 작성. 공개성 불명확하면 복사 전 STOP.
4. Gradle9.3.1 launcher CLI JAR과 JDK21/JDK17 toolchain 지정 교정; 기존 공개 앱14,918개 파일별 SHA/lock/RN 정책을 clean HEAD에서 재검증. 두 집합은 별도 manifest와 복사1회씩 관리. 원래 앱 manifest 1GiB 상한 완화 금지.
5. native/두 PUBLIC manifests/도구·디스크·원본 쓰기 격리/부모 경계가 모두 GO라면 기존 승인된 **C:\b 단일 폴더 DACL 최소 변경** 및 검증 후 동일 신규 leaf를 claim. 그때만 앱 PUBLIC 복사 최대1회 + 추가 Gradle cache 물리복사 최대1회. 실패하면 partial 보존·재시도/다른 root/다운로드 금지.
6. 두 복사 모두 PASS 및 검증된 offline tools/child env가 준비된 경우에만 기존 disposable Debug :app:bundleDebug 최대1회. 실제 AAB manifest/Hermes/ARM64/Debug cert 검사; Play signed AAB와 구별.
7. 결과를 TASK-026-RESULT/CURRENT REVIEW에 보존해 구현/보고 별도 커밋 일반 push, 원격 SHA 확인 후 중단. 신규 TASK-027 자동 발행 금지.

## 보존·금지

승인 신규 Gradle cache는 원래 앱 14,918파일의 file allowlist/1GiB cap과 **별개**다. combined 최대17,239파일/1,115,983,086바이트, 후보 총10GiB·시작 여유18GiB/진행 유지8GiB. 실제 추가 복사 전에 개인 metadata/token·cache source drift·reparse/links 확인 필수. 기존 TASK-018 cache 원본 변경 금지. SDK/Gradle/Maven/npm 다운로드, 기존 AAB/cache 정리, 비밀/실거래/기기/Play 업로드/Release/운영 접근 금지.

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**
