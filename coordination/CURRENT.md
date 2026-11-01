# 현재 협업 작업

| 항목 | 값 |
| --- | --- |
| TASK | **TASK-026** |
| 상태 | **REWORK — C:\b inherited Authenticated Users Modify ACL; 추가 ACL 승인 필요** |
| 모델 | **GPT-6.1 Sol / High** |
| 지시서 | [TASK-026 REWORK](tasks/TASK-026.md) |
| 리뷰 | [TASK-026-RESULT](reports/TASK-026-RESULT.md) · [VALIDATION](reports/TASK-026-VALIDATION.json) |
| 원격 REVIEW | a6db2b459a959884561b520841e947fec04915e5 |
| 부모 ACL gate 구현 | 27bdb5f13641b50d1cc9cff75a3f197ddf75bff3 |
| 저장공간 감사 | 9a7d2bc4dd094951cd9f6976da97bc194061e0d0 (별도 커밋·통합 완료) |
| 공개 승인 | [AUTHORIZATION](reports/TASK-026-AUTHORIZATION.md) · 파일14,918개/157,969,783bytes, 1회 stage + 1회 Debug (미소진) |
| 실제 외부 stage / Gradle / Debug key | **0회 / 0회 / 0개** |
| 테스트 | **49 PASS/0 FAIL/3 SKIP** (실제 실행기 검증 아님) |
| 갱신 | 2026-11-01 Asia/Seoul |

## 검토 결과

- C:\b 존재·현재 사용자 소유·leaf 부재·측정 조상 reparse 없음. Windows native DACL 조회에서 inherited Authenticated Users(S-1-5-11) Modify가 관측돼 **PARENT_UNTRUSTED_WRITE_ACL**로 차단. 공격/침해 증거는 아니다.
- user-approved PUBLIC manifest14,918개 실제 SHA·size·lock/RN policy·Git source 정합 확인. 실제 public copier·Debug runner는 **미구현**. Stage·Gradle·Debug 키 생성 0.
- 기존 owner 승인에는 C:\b DACL·상속 변경이 **포함돼 있지 않다**. ACL 보안 게이트 완화나 경로 우회 금지.
- Codex는 TASK-026 REWORK 코드/부정 테스트 구현을 이어갈 수 있지만, **외부 stage, 빌드, ACL 수정은 새 owner ACL 승인·모든 GO 검사 전 금지**.

## 추가 사용자 승인 요청

C:\b **디렉터리 하나만** 대상. 현재 로그인 사용자/SYSTEM/Administrators 접근은 보존하고, Authenticated Users 등 비신뢰 그룹의 Write/Modify를 제거 또는 제한해 전용 폴더로 만든 뒤 재검증. 다른 경로·C:\ 루트/재귀 ACL, 사용자 데이터·기존 cache/자격정보 변경 금지. 기존 ACL SDDL/owner는 ignored 백업에만 보존. 불명확하거나 예기치 못한 child/deny ACE/권한 오류 시 STOP.

승인이 오면 이 SAME TASK-026 REWORK에서 안전한 ACL 조정(별도 명시 허가)을 거쳐 실제 공개 stage 최대1회·Debug 최대1회(기존 승인)로 진행할 수 있다. **새 TASK-027 발행하지 않는다.**

## 계속 유지

**SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.** Release 서명, Firebase/실계정·Play/결제·기기·운영은 미승인.
