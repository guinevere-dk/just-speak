# TASK-026 — 추가 사용자 승인: 제한 프로세스 진단 1회와 공개 Gradle 캐시 복사 1회

- 기록: 2026-11-01 KST
- **상태: OWNER_APPROVED_ADDITIONAL_NATIVE_AND_PUBLIC_OFFLINE_CACHE**
- 사용자 승인: ChatGPT가 (A) Windows 제한 토큰·Job 격리를 유지한 새 합성 자식 프로세스 시험 최대 1회 및 (B) TASK-018 보존된 공개 Gradle 캐시·배포본 최대 2,321개 / 958,013,303바이트에 대해 파일별 SHA·공개성·민감정보 검사 후 한 번 독립 복사할 것을 물었고, 사용자가 **“승인한다”**라고 답했다.
- 기존 TASK-026-AUTHORIZATION(앱 공개14,918파일 1회 복사 + disposable Debug bundleDebug 최대1회), TASK-026-ACL-AUTHORIZATION(C:\b 단일 폴더 최소 DACL 조정)은 별도이고 아직 미소진이다. 새 승인은 기존 실행 한도를 늘리지 않는다.

## A. 새로운 Windows synthetic native fixture — 추가 최대 1회

1. 기존 native fixture 실패 2회(각 0xC0000142)는 소진된 것으로 간주하고 재사용/정리하지 않는다. 이번은 새로운 ignored 경로에 원자 receipt로 사전 예약한 **세 번째 진단 최대1회**다.
2. 실행 전 제한 프로세스의 CREATE_NO_WINDOW 플래그·STARTUPINFO/stdio·environment·token/Job 관련 코드를 검토해 가설을 정하고 필요한 최소 변경만 한다. 기존 WRITE_RESTRICTED token, 원본 App.tsx/.git/node_modules 쓰기 차단, Job kill-on-close, 승인 디렉터리 경계는 절대 제거하지 않는다.
3. fresh non-sensitive synthetic fixture에서만 실제 child를 시작한다. child exit/phase/Win32 status, stdout/stderr의 민감정보 없는 제한 길이 기록, synthetic output hash/size, 원본 WRITE_DENIED, Job/descendant 종료를 검사한다. 해당 실측이 불완전하거나 다시 0xC0000142면 STOP. 네 번째 이상 실행/자동 재시도 금지.
4. 이 추가 승인은 실제 C:\b ACL 변경 또는 승인 leaf 생성/실제 Gradle 실행을 시험 대상으로 확장하지 않는다.

## B. TASK-018 보존 공개 Gradle/Maven 입력 — 별도 독립 복사 최대 1회

허용되는 **원본 세 subtree**:
- TASK-018 보존 Gradle9.3.1 추출 배포본: 최대314파일 /151,910,344바이트.
- TASK-018 보존 gradle-home/caches/modules-2/files-2.1: 최대1,324파일 /803,973,784바이트.
- TASK-018 보존 gradle-home/caches/modules-2/metadata-2.107: 최대683파일 /2,129,175바이트.
- 최대 **2,321파일 / 958,013,303바이트**. 다른 Gradle 전체 cache, daemon, transforms, gc/lock markers, init/user properties, credentials, 키, 로그, 이전 APK/AAB나 build outputs는 허용되지 않는다.

1. **복사 전에** 세 subtree의 상대경로·파일별 실제 size/SHA256·nlink/realpath/reparse·고정 Gradle/Maven 공개 출처/버전을 검증해 ignored 파일별 manifest/digest를 만든다. binary·metadata에 개인 경로, private repository URL, 인증 token/password 등이 있는지 점검한다. 안전한 PUBLIC provenance를 입증할 수 없거나 미확인·누락·drift가 있으면 복사 전 STOP. 예상 후보라는 이유만으로 무조건 복사하지 않는다.
2. 읽기 전용 원본 보존. 승인된 단 하나의 신규 후보 **C:\b\t025-a217d7f-f240a08d** 내부 gradle-home/caches/modules-2/{files-2.1,metadata-2.107} 및 tools/gradle-9.3.1에만 별도 O_EXCL 물리 복사 최대1회. 원본·사본 SHA/size 및 서로 다른 파일 identity, ACL/경로 격리 확인; partial 보존, 덮어쓰기·재시도·기존 캐시 직접 공유·새 다운로드 금지.
3. 기존 앱 공개 source/설치 dependency 승인 **14,918파일 /157,969,783바이트**와 별도 장부 및 각자 manifest·한도 적용. 두 범주의 최대 합은 **17,239파일 /1,115,983,086바이트**로 앱 source의 기존 1GiB 상한보다 크다. 앱 stager의 기존 1GiB/단일16MiB 정책을 전역 완화하지 않고 **캐시 승인 manifest에 고정된 개별 크기/sha 한도만 별도 적용**한다. 전체 후보 최대10GiB, 준비 전18GiB 및 진행 중8GiB 여유 유지.
4. 캐시 복사 성공만으로 Gradle offline dependency graph 전체가 완결됐다고 주장하지 않는다. Gradle CLI 실행기 JAR과 JDK17·21 toolchain 지정 및 offline 캐시 구조를 별도 검증. 재취득/원격 다운로드, SDK/JDK/npm 설치·승인 외 repository cache 조회 금지.

## 실제 실행 절차와 기존 승인 관계

1. 먼저 새로운 native fixture가 실제 PASS하고, 추가 캐시의 PUBLIC manifest/민감정보 검사 및 앱 파일14,918개 원본 불변 SHA, 오프라인 도구, parent ACL/reparse·원본 쓰기 격리·공간 모두 GO여야 한다. **이 조건 이전에 실제 후보 생성·앱 복사 1회 소진 금지.**
2. 이미 별도 승인된 C:\b 한 디렉터리의 DACL 원본 백업/최소 변경 및 native 재검증이 통과한 경우에만 단일 승인 leaf를 claim. 기존 앱 PUBLIC 1회와 **이번 캐시 PUBLIC 별도1회**를 서로 독립된 기록/예산으로 복사. 단계 실패 시 partial 보존/STOP.
3. 앱과 캐시 모두 검증되고 JDK/Gradle/SDK 경계가 안전한 경우에만 기존 승인의 disposable :app:bundleDebug **최대1회**. 실패·오프라인 dependency 누락 시 자동 재시도/다운로드 금지.
4. 본 승인으로 signed Release AAB, Play upload key/DPAPI/Firebase private, Google Play 게시·테스터/상품 변경, 실제 기기/계정·실결제·AI/RTDN/Render/운영 DB/개인 음성 접근, 과거 cache/후보 삭제를 허가하지 않는다.
5. 상태 불변: SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false / NO_GO_SIGNING_WRAPPER / BLOCKED_RELEASE_PATH.

이 승인은 **검증된 경계 안의 추가 2건에 대한 최대 횟수 승인**이다. 미검증 자료·임의 root·권한 우회에 대한 포괄 승인이 아니다.
