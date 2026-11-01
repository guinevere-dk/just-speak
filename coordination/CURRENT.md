# 현재 협업 작업

| 항목 | 값 |
|---|---|
| 현재 TASK | **TASK-026** |
| 상태 | **REWORK — 사용자 C:\b ACL 조정 승인 완료 / 안전 사전검사 후 기존 1회 staging·Debug 승인** |
| 권장 모델·추론 | **GPT-6.1 Sol / High** |
| 지시서 | [TASK-026](tasks/TASK-026.md) |
| **새 ACL 승인** | [TASK-026-ACL-AUTHORIZATION](reports/TASK-026-ACL-AUTHORIZATION.md) |
| 기존 PUBLIC 복사·Debug 승인 | [TASK-026-AUTHORIZATION](reports/TASK-026-AUTHORIZATION.md) |
| 이전 REVIEW | [RESULT](reports/TASK-026-RESULT.md) · [VALIDATION](reports/TASK-026-VALIDATION.json) |
| 브랜치 | codex/isolated-learning-transfer |
| 최근 구현 | 27bdb5f13641b50d1cc9cff75a3f197ddf75bff3 (부모 ACL gate만 구현) |
| 이전 REVIEW HEAD | a6db2b459a959884561b520841e947fec04915e5 |
| 대상 ACL | **C:\b 단일 디렉터리**, current user/SYSTEM/Administrators 권한 유지 · 비신뢰 그룹 Modify/Write 제한 |
| 공개 파일 | 14,918 files / 157,969,783 bytes, 기존 manifest/policy SHA 유지 |
| 현재 PUBLIC copy / Gradle / Debug key | **0회 / 0회 / 0개** |
| 검증 | 49 PASS / 0 FAIL / 3 SKIP (실제 copier/Debug runner 미완성) |
| 갱신 | 2026-11-01 Asia/Seoul |

## Codex TASK-026 REWORK 재개

1. AGENTS.md/PROTOCOL/이 문서/TASK-026의 마지막 ACL 추가 승인 섹션과 두 AUTHORIZATION 문서 읽기, clean fetch/ff-only/workspace:check.
2. 기존 fixture-only copier·서명 wrapper NO-GO는 유지. 승인된 파일14,918개·정확한 root만 복사할 수 있는 **한정 실제 copier/Debug runner**의 구현·focused 부정 테스트부터 완료. 이전처럼 read-only parent 검사만으로 끝내지 말 것.
3. **C:\b만** owner/DACL/상속/예상 밖 child/reparse 검토, 원시 ACL ignored 백업 후 필요한 최소 ACE·상속 변경. 다른 경로·재귀 ACL/권한 상승/현재 사용자·SYSTEM·Administrators 권한 약화 금지. 변경 뒤 실제 native ACL 재검증. 실패 시 STOP.
4. 모든 파일별 승인 SHA, root 원자 claim·독립 물리 복사·원본 write 격리·디스크/오프라인 도구 검사 PASS라면 기존 승인 범위 내 **PUBLIC staging 최대1회**. 성공 후 clean child cache/도구 검증이 된 경우에만 **disposable :app:bundleDebug 최대1회**. 다운로드·자동 재시도 금지.
5. 실시 내역/차단 사유를 기존 TASK-026 RESULT에 별도 REWORK 후속으로 기록하고 CURRENT REVIEW·구현/report 분리 커밋, 일반 push/원격 확인 후 중단.

## 승인 경계

- 이번 새 승인으로 허용된 것은 **C:\b만의 DACL 조정**이다. 기존 PUBLIC staging1회 + Debug1회 승인은 아직 미소진.
- Play Release/업로드 인증서, Firebase private/DPAPI, 실사용 계정·구매·RTDN·Render/DB·녹음/기기, SDK/Gradle 다운로드/다른 root/파일 정리 미승인.
- **SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.**
