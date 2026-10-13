# 원본 유지 백업 검증과 Play 복원 승인 계획

후속 정정: 시험 폰은 Flip5 한 대이고 Fold8은 제외합니다. 별도 폰 준비를 기본 조치로 요구하지 않습니다. 아래는 이전 계획의 기록이며 현재 대안과 제한은 [05:30 가이드](VERORY_USER_ACTION_GUIDE_0530KST_2026-10-14.md#b-flip5-원본을-유지하는-복원-검증-대안)에 있습니다. 분리 합성 harness 성공은 실제 Play 개인자료 복원 gate를 대신하지 않습니다. 원본 Debug를 유지합니다.

이 문서는 계획만 기록합니다. 이번 계획 조사에서 추가 기기 조작·자료 조회·녹음 읽기·백업·내보내기·복원·이동·삭제·로그인·서버 변경·push를 하지 않았습니다. 근거는 현재 소스와 기존 익명 집계입니다.

## 현재 상태와 실행 전 기술 장애

- 현재 Flip5 APK는 v32, 설치 소스5437d24/runtime3a417ee, 해시d87e9a04…입니다. `LearningTransferModule`, VRYTR2 스트리밍 암호화·내보내기·검증·복원 코드가 포함돼 있습니다. 하지만 시작 화면은 오프라인 숫자 확인뿐이며 백업 버튼은 일반 앱의 계정 설정에 있습니다.
- 기존 백업 UI는 인증 완료 계정, 활성 owner session, guest가 아닌 owner를 요구합니다. export/verify/restore가 `controller.getIdToken(true)`를 호출하고, 초기 로그인 복원도 SDK 강제 갱신을 수행합니다. 따라서 현재 기능은 완전 오프라인 백업이 아닙니다.
- 최초 인증 계정은 자동으로 기존 guest 프로필을 연결할 수 있으며 별도 새 guest 프로필과 registry binding을 만듭니다. 이는 단순 로그인 상태 조회가 아닙니다. 선택 계정과 이 로컬 소유권 연결은 사용자 승인에 포함해야 합니다. 이미 다른 binding이 있으면 그 계정의 자료만 접근하므로 백업 범위가 기대한7개 노트/21개 참조와 맞지 않을 수 있습니다. 불일치 시 다른 계정 자료를 합치거나 임의 연결하지 않고 중단합니다.
- 현재 일반 앱의 AccountCommerceSection은 canary endpoint가 있으면 LIVE 계정 서버에 자동 연결을 시도합니다. 일반 앱의 DB·topic 초기화도 동작하며 topic preference를 저장할 수 있습니다. 단순히 일반 앱으로 들어가 백업을 누르는 방식은 로컬 전용·서버 상태 불변 조건을 충족하지 못합니다.
- **최소 선행 보완:** 일반 학습·AccountCommerce·Gateway·AI·billing을 마운트하지 않는 백업/검증 전용 진입점, 기존 SDK/owner 안전 게이트 유지, 사용자가 선택한 기존 계정만 인증하도록 구성해야 합니다. 또한 LearningTransferModule의 `audioFile()`은 아직 원문 File의 canonical equality를 먼저 검사해 집계에서 수정한 별칭 문제를 처리하지 못합니다. 동일 Context 증명 resolver를 재사용하는 로컬 최소 보완과 합성·타입·native 검증이 먼저 필요합니다. 지금 이 보완이나 빌드를 실행한 것은 아닙니다.

현재 확인된 전체 집계는 노트7·제출7·SQL 단어장18, 참조21개/6,151,975bytes/max1,758,587bytes입니다. 녹음 크기·개수 조건은 통과했지만 소유권별 백업 범위, logical JSON UTF-8 4MiB 조건, 내부 여유 공간80MiB 조건과 파일 제공자 내구성은 미검증입니다.

## 승인 A: 원본을 남기는 독립 백업·검증

선행 로컬 보완·검증이 끝난 뒤 아래 작업만 승인받습니다. 이 승인에는 앱 제거나 Play 전환을 넣지 않습니다.

1. 같은 Debug 서명의 백업 전용 APK가 필요하면 데이터 보존 업데이트합니다. 사용자 본인이 기존 인증 완료 계정을 선택·로그인합니다. Firebase/Google 인증 및 강제 토큰 갱신의 네트워크 통신만 허용하고, LIVE Gateway·계정 서버·AI·결제 연결은 차단합니다. 첫 계정이면 기존 guest 자료를 그 계정에 연결하는 로컬 binding 변경을 별도로 고지합니다. 새 가입·새 OAuth grant/클라이언트·권한 확대가 필요하면 이 승인으로 진행하지 않습니다.
2. 계정 소유 자료의 익명 건수와 참조 범위가 기대값에 맞는지 확인합니다. 모르는 계정이나 비어 있는 다른 프로필이면 중단합니다. 녹음·AI·자료 수정 없이 백업과 검증을 연속 진행해 source 변경을 막습니다.
3. **저장 위치는 사용자가 Android 파일 선택기에서 직접 선택합니다.** 기본 제안은 휴대폰 내부 공유 저장소의 Download 폴더, 새 이름 `VERORY-learning-날짜-시각.verorybackup`입니다. app-private/Android-data/캐시 폴더나 기존 파일 덮어쓰기를 선택하지 않습니다. 구현은 로컬 external-storage/downloads 문서 제공자만 받으며 Drive 등 cloud provider는 거절합니다. 사용자가 선택한 폴더의 별도 동기화 설정은 사용자 확인이 필요합니다.
4. **사용자만 암호를 처리합니다.** 앱의 secureTextEntry 입력란에12~128자 중 충분히 긴 새 암호를 직접 입력하며 채팅·음성·스크린샷·원격 키 입력으로 전달하지 않습니다. 입력과 저장 선택 중 agent는 화면/계층/키 입력을 수집하지 않습니다. 암호는 별도 사용자 보관 장소에 저장하고 백업 파일 옆에 평문으로 두지 않습니다. 앱은 PBKDF2-SHA256/210,000회로 AES-256-GCM 키를 유도하며 signing keystore를 암호화 키로 쓰지 않습니다. native password/PBE/key buffer는 정리하지만 JS/SDK 메모리의 모든 복사본까지 완전 소거된다고 보장하지 않습니다. 암호 복구/escrow 기능은 없습니다.
5. **백업 데이터:** 선택 owner의16개 학습 테이블, 노트·원문/전사·답변·단어장 재구성용 분석·연습·피드백 진행·topic preference, 관련 질문 catalog 및 참조 음성을 포함합니다. 현재 기대 범위는21개 참조이며 녹음 폴더30개 전체를 무차별 수집하지 않습니다. 나머지 파일의 추가 보관이 필요하면 별도 범위 결정이 필요합니다. registry/marker·auth token·설치 credential·결제 권한/영수증·server 동의 원장을 복사하지 않습니다. 복원으로 AI/구독 권한을 부여하지 않습니다.
6. 음성과 기록을 **기기 내부에서 읽어 암호화**하고 사용자가 선택한 로컬 파일에 씁니다. 학습 내용·음성을 외부 서버에 업로드하는 코드 경로는 사용하지 않습니다. 인증 통신은 별개이며 승인 대상입니다. 앱 전용 no-backup 영역에는 생성된 encrypted I/O 및 검증용 plaintext quarantine 복사본이 잠시 생기고 자동 정리됩니다. 승인은 이 생성 임시복사본 정리만 포함하며 원본/저장 백업 삭제는 포함하지 않습니다. crash residue 가능성을 숨기지 않습니다.
7. 완료된 파일을 닫고 **같은 저장 파일을 다시 선택**하여 사용자가 암호를 다시 직접 입력합니다. `verifyLocalLearning`은 인증된 final+EOF·형식·동일 owner·canonical logical snapshot을 확인하고, 원본 참조 음성을 기기 내부에서 스트리밍 읽어 hash/크기를 비교한 뒤 source snapshot을 재확인합니다. 원본 복원·overwrite는 하지 않습니다. 코드상 검증은 원본 읽기와 생성 quarantine 파일을 사용하므로 그 읽기/쓰기/임시정리도 명시적으로 승인받습니다.
8. 성공 증거는 익명 건수·파일 존재/크기·암호화 파일 hash·검증 성공 여부만 남기고 암호/record 내용/audio hash/owner ID는 보고하지 않습니다. 재시작 후 같은 계정으로 파일을 다시 열어 검증하는 작업은 승인된 검증 범위에 명시합니다. source 변경, owner mismatch, 범위/한도 초과, storage/SAF failure 또는 명시적 접근 거절이면 원본을 유지하고 중단합니다.

이 단계가 증명하는 것은 선택 owner의 **그 시점 백업과 원본의 논리/음성 일치**, 파일 재열기와 암호화 인증입니다. 신규 Play 설치에서의 실제 복원·playback, 앱 제거 뒤 파일 생존, device loss, 장시간 durability를 증명하지 않습니다.

### 승인 A를 한 번에 받을 문안

“선행 로컬 보완·검증 완료 후, 같은 서명 APK로 기존 자료를 유지하고 백업 전용 화면에서 제가 선택한 기존 인증 계정의 로그인·토큰 갱신과 필요한 최초 guest 연결을 허용합니다. 제가 직접 암호와 로컬 Download 저장 위치를 선택하고, 그 계정의 학습 기록·참조 음성을 휴대폰 내부에서 읽어 암호화 파일1개를 생성한 뒤 같은 파일을 재열어 원본과 비교 검증하는 작업을 허용합니다. 검증용 app-generated 임시복사본의 생성·정리만 포함합니다. 학습/음성 외부 업로드, 새 grant/계정, LIVE 연결, 앱 제거, 원본 삭제·복원·이동, AI·결제는 허용하지 않습니다.”

사용자는 계정·암호·위치를 앱에서 직접 선택하며 암호를 답변에 적지 않습니다. 최초 계정 연결을 원하지 않거나 인증 네트워크 자체를 원하지 않으면 현재 account-bound 구현으로 진행할 수 없습니다. Guest 오프라인 복구 방식은 별도 설계·승인이 필요하며 owner 안전 게이트를 우회하지 않습니다.

## 승인 B: Play 빌드 준비·복구 게이트, 원본 유지

현재 게시 Play는24/play.12, 소스2c7e5c9로 백업 모듈이 없는 버전입니다. 복원 모듈 포함 로컬 unsigned internal AAB/APK는dd11399에 있으나 기존 코드 수준이며 게시·실기기 복원이 미검증입니다. 이번 alias 보완을 백업 reader에 적용하고 전용 복원 진입점까지 넣은 **신규 Play 빌드는 아직 없습니다**. 새 Console-confirmed version, 기존 upload key로 AAB 서명/내부 게시 승인, 실제 배포 App Signing certificate, 같은 Firebase issuer/UID의 로그인 및 Google provider signer 등록 상태 확인이 필요합니다. 새 인증정보·권한 확대는 별도 승인입니다.

파괴적 전환 전에: 승인 A 성공, 사용자가 암호를 다시 입력할 수 있음, 내부 공유 저장소의 파일 재열기 성공, **별도로 승인된 offline PC/USB 암호화 사본** 확보/byte hash 일치 및 사용자 보관, 실제 복원 가능한 Play 빌드가 설치 가능한 상태여야 합니다. PC/USB 사본은 원본 이동이 아닌 암호화 파일 복사지만, 그 작업도 현재 승인 A 밖이므로 대상 위치와 읽기/복사 범위를 별도 승인받습니다.

가장 안전한 실제 복구 gate는 승인된 별도 기기에 같은 package의 Play-signed 신규 빌드를 설치해 같은 인증 계정과 암호로 백업을 복원하는 것입니다. 이는 추가 기기·개인 자료 복사/쓰기·계정 인증을 포함하므로 별도 승인이 필요합니다. 기존 Flip5 원본은 그대로 남습니다. 같은계정 빈 owner profile, DB8/동일 catalog, logical JSON/audio caps, 충분한 공간, row+receipt commit 및 reopen 결과를 확인합니다. target에 기존 topic preference가 있으면 restore가 중단되므로, 복원 전에 일반 학습 설정을 선택·저장하지 않는 전용 진입점이 필요합니다. 실제 playback은 다른 읽기/재생 승인을 받습니다.

## 승인 C: 원본 제거를 수반하는 전환 — 별도 최종 승인

현재 Debug certificate와 Play App Signing certificate는 다릅니다. 기존 공개 증거에 승인된 signing lineage가 없으므로 같은 package를 같은 Flip5에서 직접 update할 수 있다고 계획하지 않습니다. upload key는 Google 배포 signing key와도 다릅니다. [Android signing 원칙](https://developer.android.com/studio/publish/app-signing).

동일 기기의 일반 Play 전환은 Debug 앱 제거가 필요한 상태이며, 제거 시 internal DB·원본 녹음·registry·SDK 로그인 상태를 잃을 수 있습니다. 성공한 보관 백업만으로 무조건 복구된다고 보장하지 않습니다. A/B gate가 충족되기 전 제거·clear-data·강제 signature bypass·root 파일 이식은 금지합니다. 별도 기기 복원 gate가 불가능하다면 실패 시 전체 자료를 되살리지 못할 수 있는 잔여 위험을 사용자가 명시적으로 수용해야 하며, 원본 Debug를 유지하는 선택이 기본입니다.

gate 통과 후에만 “검증 완료된 backup hash/보관 사본/신규 Play build/same-account 복구 결과”를 제시하고 **Debug 제거1회 → Play 설치 → 빈 같은 owner에 restore1회**를 별도로 승인받습니다. 복원은 실제 신규 파일/DB 행을 씁니다. 다른 계정·비어 있지 않은 target·catalog/receipt/password 오류는 overwrite/merge 없이 중단합니다. 로컬 기록 ID는 재생성되므로 익명 건수/내용·음성 일치 기준을 사용하며 결제/구독/AI 권한은 서버·Play 검증으로 다시 얻어야 합니다. 실패 시 보관 백업을 유지하고 초기화/추가 제거를 반복하지 않습니다.

현재는 모든 A/B/C 실제 작업이 미실행이며 release gate2/5입니다. 기술 장애는 backup-only route 격리, transfer reader 별칭 보완, 선택 owner/JSON/space 확인, native SAF·재시작 내구성, 신규 복원 Play 빌드/동일 계정 인증·서명 호환성 및 실제 독립 restore gate입니다.
