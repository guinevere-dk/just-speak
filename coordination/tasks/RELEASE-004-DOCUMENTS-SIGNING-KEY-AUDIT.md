# RELEASE-004 — Documents 서명키·대응 암호 파일 감사

**2026-11-06 KST · OWNER_AUTHORIZED / LOCAL_EXECUTION_PENDING**

## 목표 및 오해 방지

사용자가 직접 승인한 범위는 **본인 Windows Documents 폴더 내부에서 매일 오픽 관련 서명키/인증서 후보를 한 차례 찾아, 각 후보에 확실하게 대응하는 로컬 암호 파일로 실제 개인키 사용 가능성을 확인하는 것**이다. 앱/기기/Play 변경 승인이 아니다.

기존 [P12 결과](../reports/RELEASE-004-ALPHA87-P12-SIGNER-CHECK-RESULT.md): 지정 PKCS12의 암호/MAC 확인 성공, cert SHA256 `E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0`(Play **upload** cert와 일치). 단, 개인키 서명 검증은 0회. Flip5 `com.justspeak.app` 1.1.5(84) 설치본의 실제 cert는 `CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B`.

**업로드 인증서와 설치 인증서가 다르다고 업로드 키가 잘못됐다고 판단하지 말 것.** Play App Signing에서는 Google의 앱 서명키와 개발자 업로드 키가 별개일 수 있다. 설치본의 CF31... 개인키가 Documents에 없더라도 Play 배포 불가능 판정은 금지. 다만 현재 Flip5에 USB 직접 업데이트할 수 있는지의 문제는 별개다. 설치 출처/Play 앱 서명 여부는 이 감사로 단정하지 않는다.

## 단일 작업 범위

1. 기준 repo `guinevere-dk/just-speak`의 `codex/isolated-learning-transfer`에서 AGENTS, CURRENT, 위 결과보고서를 읽고, 원격 ff-only/clean 및 `npm run workspace:check`로 소스 계보만 확인한다. 기존 미커밋 변경을 보존하고 인증서 파일을 Git 경로로 가져오지 않는다.
2. Windows에서 실제 Documents Known Folder를 확인해 **그 폴더 내부만** 한 번 탐색한다. 폴더 이름이 `Documents`가 아닌 다른 위치로 리디렉션된 경우에도 알려진 폴더의 실제 경계 안에서만. 루트 드라이브/다운로드/OneDrive 전체/다른 사용자 프로필로 확장하지 않으며 링크·junction·reparse point를 따라가지 않는다. 읽기 거부/오프라인 경로는 우회하지 않고 해당 후보를 건너뛴다.
3. `.p12/.pfx/.jks/.keystore/.ks/.pem/.key/.cer/.crt` 같은 **서명 관련 확장자·파일명·크기·타입 등 메타데이터만** 일회성 인벤토리한다. 이름만으로 매일 오픽 소유를 확정하지 않는다. 기존 빌드/서명 스크립트·release manifest·로컬 기록 등 **명시적 출처 증거**로 `just-speak`/매일오픽 관련 후보만 좁힌다. 무관한 프로젝트의 개인키/암호 파일은 열거나 복호화하지 않는다. 공인인증서·업무/금융 인증서 등 관련성이 불분명하면 제외한다.
4. 기존에 이미 검증된 업로드 P12는 같은 파일로 확인된 경우 불필요한 MAC/암호 검증을 반복하지 않는다. 대신 **해당 파일의 개인키 실제 사용 가능성**을 확인한다. 후보별 암호 파일은 같은 프로젝트·동일 별칭/파일 매핑·기존 서명 설정 등 명확한 대응 근거가 있을 때만 **그 한 파일**을 열도록 허용한다. 무관한 암호 파일 대량 열람/시도, 사전식 추측, 빈/기본 암호 추측, 다른 Windows 계정의 DPAPI 해제, 권한 변경 금지.
5. 명시적으로 짝이 확인된 암호 파일이 CurrentUser DPAPI 보호 형식이면 **현재 사용자 권한·허용된 기존 API로만** 메모리 안에서 복호화한다. 암호는 stdin/PTY/명령행 인자/환경변수/클립보드/화면 캡처/로그/Git/보고서로 전달하지 않는다. 원시 stdout/stderr·전체 경로·alias·SID·암호 파일 이름/내용·개인키 바이트를 수집·게시하지 않는다. 코드가 어떤 보호를 실제 보장하는지 검증하며, 이전 metadata-only Windows 핸들의 허위 배타성 보장을 재사용하지 않는다.
6. 관련 후보의 공개 인증서 SHA256을 **전체 64자 기준**으로 `E7E31A...C4885E0`(Play upload)과 `CF3129...971D115B`(Flip5 설치본)에 비교한다. 가능하면 **비밀키 내보내기 없이** P12/JKS 내부 PrivateKeyEntry를 직접 사용해 **새로 생성한 무해한 임시 난수 데이터**를 로컬에서 1회 서명하고 대응 공개 인증서로 서명 검증까지 통과시키라. 이는 앱 APK/AAB 서명이 아니며 임시 입력·서명은 외부로 내보내지 않는다. 인증서/MAC 확인만으로 `PRIVATE_KEY_USABLE` 판정 금지. 개인키와 공개 인증서가 실제 쌍을 이루는지도 검증한다.
7. 후보가 여러 개면 각 후보의 출처·서명 대상 구분을 한정적으로 확인한다. 단순 후보만으로 모든 키의 암호를 시험하지 않는다. **추가 키를 찾는 이유는 (a) 기존 설치본과 일치하는 로컬 키 존재 여부와 (b) Play 업로드 개인키 실제 사용 확인** 두 가지다. 인증서가 공개 `.cer/.crt`로만 발견되면 개인키 보유와 분리해 기록한다. 동일 개인키 후보를 찾지 못하면 `DOCUMENTS_MATCHING_PRIVATE_KEY_NOT_FOUND`로만 보고하고 Play 배포 불가라 결론 내리지 않는다.
8. 보고서 `coordination/reports/RELEASE-004-DOCUMENTS-SIGNING-KEY-AUDIT-RESULT.md`에 **검색 경계/후보 총수·관련 후보수·공개 인증서 지문별 분류·대응 암호 확인 여부·개인키 challenge 서명/검증 결과·확실한 사실/추정/NOT_TESTED**를 기재한다. 키 위치는 공개 문서에 정확 경로 대신 `UPLOAD_KEY_CANDIDATE`, `DEVICE_SIGNER_CANDIDATE` 등 추상 식별자만 쓴다. 필요하면 로컬 Git 제외 보호 영역에 매핑을 저장하되 비밀값/파일 본문 복사 금지. 보호 파일 전후 메타데이터(가능한 범위), 앱/키 변경0, 오류·제외 범위를 함께 적는다.
9. CURRENT를 이번 지시 범위와 실제 결과에 맞게 갱신하고 **보고서 + CURRENT만** 일반 commit/push, 원격 SHA 대조하여 REVIEW로 멈춘다. 성공 시 'Play upload key 실제 사용 가능', 'Flip5 직접 업데이트 동일 서명키 발견/미발견', 'Play 앱 서명키 여부 미확정'을 각각 구분. 다음 TASK/권한 요청은 결과 검토 뒤에 한다.

## 엄격한 비변경 경계

- **허용:** 지정 Documents의 서명 관련 메타데이터 1회 조사, 관련성이 입증된 후보의 인증서·대응 암호 파일 제한적 읽기/DPAPI, 임시 메모리 서명·검증, 정제된 보고서만 Git에 게시.
- **금지:** 모든 인증서·비밀번호의 무차별 잠금 해제; 다른 앱 계정의 비밀 탐색; 인증서·키 복사·수정·회전·재발급·삭제; ADB/AVD/Flip5 명령; 기기 앱 설치·시작·다운그레이드·데이터 변경; APK/AAB 생성·서명; Play 업로드/트랙 변경; Render/Firebase/실계정·유료 AI/결제.
- 앱88 원본 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 불변. AAB88 서명0/1·Gradle 진단0/1, Track B backup/restore0/1 미소진; TASK-026/028 HOLD, AAB_READY=false, PRODUCTION_NO_GO 유지.

**중요:** 이번 작업은 '서명키 보유 여부·비밀번호 파일 적합성' 검증이지 Play 배포 승인이나 설치본의 실제 설치 출처 판정이 아니다. 접근 경계·권한·암호 대응 관계가 입증되지 않는 후보만 `SKIPPED` 처리하고 나머지 확인을 계속해 한 번에 정리한다.
