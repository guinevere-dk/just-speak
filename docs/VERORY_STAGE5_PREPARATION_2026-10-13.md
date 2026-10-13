# Play 전용 후보 및 폐쇄 테스트 준비

현재 준비 기준: [한 대 기준 검증](VERORY_SINGLE_PHONE_READINESS_2026-10-13.md), [단일 후보 manifest](../artifacts/verification-20261013/single-phone/current-preparation.json). Flip5만 시험 대상이며 Fold8 제외. 별도 폰을 기본 요구하지 않고 원본 Debug 유지.

source **9b4e49fba9be5bb910a4891321e24c1dac1c7676** / branch **codex/isolated-learning-transfer**. 로컬 unsigned internal Play preview와 signed Debug preview 빌드, 실제 패키지 manifest·DEX flag·해시 검증을 완료했습니다. 기기 설치·실계정·실자료·실구매·게시·push·LIVE 변경은 없습니다. [통합 검증](VERORY_TRANSFER_FAILURE_HARDENING_2026-10-13.md), [사용자 조작 가이드](VERORY_USER_ACTION_GUIDE_0530KST_2026-10-14.md).

## 빌드와 검증된 범위

기존 internal variant, strict boolean, Firebase 공개 설정 생성기, signing 정책과 wrapper를 재사용했습니다. 새 wrapper **-TransferWorkspace**는 **-InternalPlayCanary + Build**에서만 허용하고 로그·identity를 분리합니다. 실제 upload key·DPAPI를 읽는 signed Play wrapper 실행은 하지 않았습니다. fake key/process 회귀만 실행했습니다.

검증한 unsigned 명령은 기존 로컬 JDK21/SDK/공개 설정을 사용하며 EXPO_OFFLINE=1, EXPO_NO_DOTENV=1, EXPO_NO_TELEMETRY=1에서 실행했습니다.

```powershell
./android/gradlew.bat -p ./android :app:bundleInternalPlayRelease --offline --no-daemon --no-configuration-cache -PveroryInternalPlayAccountCanary=true -PveroryInternalPlayUnsignedPreview=true -PveroryInternalPlayTransferWorkspace=true -PveroryFirebaseConfigFile=C:/Temp/verory-approved-google-v28/google-services.json -PveroryNativeBuildStagingDirectory=C:/Temp/verory-internal-play-transfer-native -PreactNativeArchitectures=arm64-v8a
```

AAB SHA256 **e7aa3a756842c214aa07da6267c136d378cc618400f63d0a268e76ba806f443e**,25,805,010 bytes,unsigned; actual version32/**1.0.0-beta.5-dev.canary.1.internal-play.preview**, packagecom.justspeak.app/min24/target36. AAB manifest/resources를 aapt2로 변환해 읽었고 DEX에서 transfer/internalCanary=true, metadata/DEBUG=false를 확인했습니다. 임시 변환 APK는 설치하지 않습니다. unsigned AAB는 게시·설치 산출물이 아니며 **32의 Console 가용성은 미확인**입니다.

Debug SHA256 **6a9daacb2ca58d021ef524296618e994680db85321bf75fdea6a0d2782c72f5d**,60,781,995 bytes,fac61745 signer,이전 승인 APK와 요청 권한 동일;32/**1.0.0-beta.5-dev.canary.1.transfer-preview**,not installed. Native transfer guard26, read-only metadata guard35. 이번 검증 대상은 기존 Flip5/API36이며 지원 버전 전 범위를 실검증하지 않았습니다.

## 제출 전에 필요한 조건

| 항목 | 현재 확인 | 다음 확인 및 권한 |
|---|---|---|
| source/검사 | runtime9b 불변; 후속149 suites/1718 PASS/2 skips, Node 종료 재검증 포함; 강화 harness7 PASS/TypeScript PASS; runtime 두 빌드 증거 유지 | 실제 서명·게시 대상 source/hash 변경 시 새 검증. 현재 기준은 single-phone/current-preparation.json |
| Console 버전 | 게시24/play.12 source2c7e5c9,새번호 미확인 | 실제 모든 트랙 최고code 확인 후 번호 선택; 번호를 추측하지 않음 |
| provider | 전용 UI password/current SDK/authorized Google;새Google grant 자동 fallback 없음 | Google-only 전용 구현 완료; 실제 기존 승인 계정 선택·설정 확인 및 첫 Firebase 계정 생성 영향은 별도 승인 필요 |
| restore | VRYTR2/소유권/빈target/멱등성 합성 PASS; Flip5만 시험 대상, Fold8 제외; 분리 합성 namespace+실제 controller 재시작 검사 추가 | 실제 Play 개인자료 복원은 미검증. 별도 폰을 요구하지 않고 원본 Debug 유지; 합성 성공으로 삭제/서명 전환 gate를 통과시키지 않음 |
| 서명 | Debugfac와 PlayCF31 다름,uploadE7 별개 | Debug 제거·Play 교체는 백업·독립copy·freshrestore 확인 뒤 별도 최종 승인 |
| 구독 | free-only canary 구매차단,클라이언트/서버/원장 합성 PASS | product/base-plan/실제 KRW가격/tester/Publisher·RTDN·ack 실제 검증; credentials/grants 확대는 별도 승인 |
| 운영 | LIVE/source2c7e5c9 및 release2/5 유지 | LIVE 시험변경 금지; 서버·비용·게시 범위를 따로 보고 |
| UI | 320/360/840·200%·가상IME source regression PASS | 허가된 실제 기기에서 cold/keyboard/fold/TalkBack/picker 확인;암호입력 중 자동화·캡처 중단 |
| closed test | 증거/해시/사용자 guide 준비 | 실제 테스터·기간·인원·reviewer 계정과 트랙 상태는 Console 미확인; 없는 값·화면을 추측하지 않음 |

## 실제 시험 행렬

1. cold 전용entry에서 일반 학습·Gateway·결제 자동 시작 없음; 동의 전 AccountAuth/DB/registry calls0.
2. verified owner만 허용, old handler/lateSDK/account switch 권한회수,실제 로그인·로그아웃·offline 재열기 확인.
3. 원본 유지 백업: 동일owner scope,4MiBJSON/8MiBperAudio/12MiBtotalAudio/1024/80MiBfree,로컬 새 SAF파일,닫고 재열어 final/EOF/bytes/hash/logicalsnapshot 동일; 실제 durability 별도.
4. 독립 복원: 비어 있는 owner target,guest 보존,wrongowner/password/catalog/storage/nonempty 중단;receipt중복·crash재실행·실파일scope 확인.
5. 라이선스 시험 구독: 최초/월무료 중복 없음,총33·소진/갱신일 안내,pending/offline/hold 거부,복원·renew/cancel/grace/expiry/refund RTDN 서버 검증. mock을 실제 구매로 표시하지 않음.
6. 사용자가 실값·대상·위험을 확인한 뒤 signed Play 준비/게시/LIVE 또는 최종 삭제 각각 별도 범위를 승인.

현재 상품12900/33은 논의·시험 기준이며 과거60/120 설계나 Console 미확인값을 최종약정으로 쓰지 않습니다. 임의 추가결제·무제한 권한은 허용하지 않습니다. 기존 인증정보·OAuth grant·권한을 새로 만들거나 넓히지 않았습니다.
