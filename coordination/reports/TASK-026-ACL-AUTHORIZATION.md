# TASK-026 — C:\b 전용 ACL 변경 추가 승인

- 일시: **2026-11-01 (Asia/Seoul)**
- **상태: OWNER_APPROVED_LIMITED_DACL_CHANGE**
- 사용자 승인: ChatGPT가 "C:\b 폴더 하나에 한해 현재 사용자·SYSTEM·Administrators의 권한은 보존하면서, 다른 인증된 사용자 그룹의 쓰기·수정 권한을 제한하도록 Codex의 ACL 변경을 승인하시겠습니까?"라고 요청했고, 사용자가 **"승인한다"**라고 명시했다.
- 대상은 **Windows C:\b 디렉터리 한 개의 DACL/상속 설정만**이다. 승인된 외부 staging leaf C:\b\t025-a217d7f-f240a08d는 원자 claim 전에 여전히 미존재여야 한다.
- 기존 한정 승인: TASK-026-AUTHORIZATION.md — PUBLIC 물리 복사 1회 + disposable Debug bundleDebug 최대 1회(실행 0회, 아직 미소진).

## 정확히 허용되는 조치

1. 변경 **전** C:\b의 owner/DACL/SDDL, inherited/explicit ACE 및 해당 디렉터리 자식 상태를 **읽기 전용으로 확인**. SID·원시 SDDL·개인 식별 정보는 **새 ignored artifacts/task-026-acl-* 폴더에만 로컬 백업**. Git/보고서에는 검증 여부와 요약만 기록.
2. 변경 대상이 안전한 일반 디렉터리이며 현재 사용자 소유이고, 미예상 자식·reparse/junction·복잡한 deny/해석 불가 DACL·다른 소유자·타 프로세스 claim이 없을 때만 최소 변경. 현재 로그인 사용자·SYSTEM·Administrators의 **실효 접근권을 보존**하고, 해당 디렉터리에 상속된 Authenticated Users(S-1-5-11) 등 **비신뢰 주체의 Write/Modify/Delete/ACL 변경 권한만** 제한·제거한다. 단순히 IsInherited만 무시하여 검사 통과 처리 금지.
3. **C:\b 한 디렉터리에만** 필요하다면 상속 보호 설정을 적용해, 위의 과도한 inherited ACE가 다시 적용되지 않게 한다. 현재 사용자의 기존 유효 쓰기 접근을 보존하는 데 필요한 최소한의 현재 사용자 ACE만 명시화 가능. 타 사용자에게 추가 권한 부여 금지.
4. **비재귀 한정**: C:\ 루트, 다른 하위 폴더, 기존 프로젝트, 사용자 프로필, SDK/JDK, 다른 파일·폴더 ACL/소유권·시스템 정책은 변경하지 않는다. icacls /T, /reset, 광역 Everyone Allow, 강제 takeown, 관리자 권한 상승·대체 root 금지. 기존 데이터 삭제·이동 금지.
5. 변경 뒤 별도 Windows native ACL 재측정으로 parent owner/current-user/SYSTEM/Administrators 권한 보존, 비신뢰 writer 부재, leaf 미존재, reparse 안전·claim 조건을 검증. 재측정 실패·소유권/ACL 변동·권한 부족 시 **STOP하고 보고**. 잘못된 ACL을 바로잡겠다고 무단 추가 변경/복원·폭넓은 권한 조정 금지. 백업은 보존.
6. **ACL 조정만으로 PUBLIC_STAGE_PASS를 선언하지 않는다**. 실제 한정 copier 및 Debug runner의 구현·부정 테스트, 승인 파일14,918개 전체 SHA·manifest·RN 정책·lock, 원본 write/output containment, 오프라인 도구와 disk 한도를 별도로 검증한다.

## 승인을 확대하지 않는 사항

- 이미 승인된 공개 집합 **14,918개 / 157,969,783bytes**와 manifest SHA f240a08dd9507729c3c1196ba9f0f8e3335866ee1f5b4022da2b8e970d191910 변경 불가. 기존 물리 복사·Debug 승인 회수도 늘어나지 않는다.
- Play upload key/DPAPI/Firebase private, Release AAB/실계정·실결제/RTDN/운영/Play Console 업로드·기기, 추가 다운로드·SDK/Gradle 설치, 타 ACL 변경, 파일 정리는 미승인.
- 상태: SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH 유지.

이 별도 승인은 같은 **TASK-026 REWORK**에 적용된다. 새로운 TASK 번호를 만들지 않으며, 선행 검사 중단 시 사용자에게 결과와 정확한 blocker를 보고한다.
