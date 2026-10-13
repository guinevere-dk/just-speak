# Flip5 한 대 기준 복원·구독 출시 준비 검증

실행 소스는 **9b4e49fba9be5bb910a4891321e24c1dac1c7676**로 고정했습니다. 이후 소스 c999b63은 테스트/문서만, eedf39b은 중단 확인 assertion/정확한 재시작 설명만 바꿨습니다. 현재 runtime과 APK/AAB는 같고 원격 push·게시·LIVE 변경은 없습니다. [현재 후보 manifest](../artifacts/verification-20261013/single-phone/current-preparation.json)가 이전 후보를 대체하는 한 곳의 기준입니다.

## 추가 폰 없이 구현한 기술 대안

기존 Java VRYTR2 암호화·archive·audio stage와 SQLite를 사용하는 backup-only harness에 실제 TransferWorkspaceController를 연결했습니다. 두 합성 저장 공간을 분리하고 백업 후 원본 DB/파일 접근을 거부합니다. target의 기존 합성 guest를 보존하고 별도 빈 owner에 복원하며 새 record/audio ID와 원본 bytes를 확인합니다. stage 한 번과 transfer audio 한 개 게시를 확인한 뒤의 중단, full DB/registry 재개방, 빈 owner 준비/재개, 같은 열린 controller의 영수증 중복 차단이 통과했습니다. 원본 음성 hash/노트와 target guest의 노트/음성이 그대로입니다. 원본 읽기 시도는 0입니다.

성공 후 full reopen 영수증 멱등성은 기존 서비스+registry 테스트가 증명합니다. 전용 controller는 성공한 nonempty owner를 빈 대상 제한으로 거절하므로 성공 후 UI 재진입 replay까지 검증했다고 주장하지 않습니다. 원본 보호 제한을 완화하지 않았습니다.

SDK 계정·토큰, SAF 선택, Android Os, Windows directory fsync는 명시적 합성 경계입니다. 실제 Android process kill, 실제 signer/provider/개인자료 Play 복원 증거가 아닙니다. AVD 4개 이름은 기존 emulator -list-avds로만 확인했습니다. boot/userdata 읽기/reset/install은 0회입니다. Flip5만 시험 대상이며 개인용 Fold8은 제외합니다. 별도 폰을 기본 준비물로 요구하지 않습니다.

## 구독·서버 출시 차단 보강

- uncertain provider timeout과 결과 commit 실패 뒤 실제 합성 server/ledger/results를 닫고 재개방해 동일 ID retry의 dispatch·차감 중복이 없음을 확인했습니다.
- canary는 위조 paid body와 직접 AI 요청을 거절하며 세 원장의 재개방 뒤 구매 unavailable/free3을 유지합니다. Publisher 조회·ack와 AI upstream 호출은 0입니다.
- live 설정에 mockUpstream을 주입해도 health200만 가능하고 readiness/생성은503이며 사용량0을 유지합니다. mock 성공이 운영 권한이 되지 않습니다.
- 기존 계정 전환/로그아웃/오프라인, 무료 첫 달 경계, 구매 중복·복원/갱신/취소/만료 검사는 전체 검증에 포함했습니다. runtime 변경 필요성은 발견하지 않았습니다. 구매 닫힌 free-only canary를 유지합니다.

월12,900원·최초3=첫 달3·이후 월무료3·유료월총33/무료3 별도가산 없음은 검증한 제안입니다. 출시 상품/Console 실제 가격으로 확정하지 않았습니다. 임의 추가 과금·무제한은 제공하지 않습니다.

## 증거와 한계

전체 **149 suites /1,718 PASS /2 intentional skips /0 assertion failures**, inventory 정확 coverage. 전체 단계 source c999b63이며 eedf39b의 강화 assertion 후 복원 **7 PASS**와 TypeScript PASS를 따로 보존했습니다. Node process 보고서 없는 종료가 group3회+isolated1회 있어 affected suites를 새 프로세스로 재검증했습니다. 0xC0000409 원인은 확인하지 못했으며 첫 시도 전체 무중단 PASS라고 보고하지 않습니다. [최종 집계](../artifacts/verification-20261013/single-phone/full-suite-summary.json), [첫 실행의 불완전 coverage 기록](../artifacts/verification-20261013/single-phone/initial-full-run.json), [강화된 복원 결과](../artifacts/verification-20261013/single-phone/final-harness.json), [독립 검토](../artifacts/verification-20261013/single-phone/review.md).

runtime9b의 TypeScript·signed Debug·unsigned internal Play 빌드/패키지 증거를 유지합니다. APK SHA6a9daacb…2c72f5d, 60,781,995bytes, 기존 fac61745… signer; AAB SHAe7aa3a75…6f443e, 25,805,010bytes, unsigned preview32/Console 번호 미확인. 실제 ordinary Release 최신 빌드를 검증했다고 주장하지 않습니다. 기존 Expo doctor20/21 비CNG native-sync 경고는 남아 있고 의존성/native configuration은 바꾸지 않았습니다.

실제 새 UI 캡처·새 설치·인증·개인자료 백업/복원·결제·paid AI·Play 게시·LIVE 배포는 수행하지 않았습니다. 실제 Publisher/RTDN 및 SDK/SAF/kill/fsync/Flip5 fold/큰 글자/TalkBack은 미검증입니다. 실제 Play 개인자료 독립 복원 proof가 없으므로 Debug 제거/초기화/서명 전환은 보류하고 원본 앱을 유지합니다. 현재 실제 출시 gate2/5가 합성 검사만으로 상승한 것으로 보고하지 않습니다. [아침 첫3개 조치](VERORY_MORNING_FIRST_THREE_2026-10-14.md), [전체 사용자 가이드](VERORY_USER_ACTION_GUIDE_0530KST_2026-10-14.md).
