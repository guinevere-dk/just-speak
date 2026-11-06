# RELEASE-004 Alpha87 — Windows 표준 QA 계정 단계 결과

2026-11-06 KST · **REVIEW / INTERACTIVE_USER_ACTION_NEEDED / ACCOUNT_SETUP_NOT_RUN / DEVICE_QA_NOT_RUN**

## 적용한 최신 승인과 중단 지점

협업 브랜치 `codex/isolated-learning-transfer`의 원격 **`3bb31b56f0c89ac23f65e098f3f7a85fcd172a07`**을 확인했다. 깨끗한 로컬 `3b97acffb0e9491c4926ed2cfe9321943610a9b5`에서 fetch 후 ff-only 동기화했다. [지시서 마지막 Windows 표준 QA 승인 절](../tasks/RELEASE-004-ALPHA87-OFFLINE-QA.md), [계정 승인서](RELEASE-004-ALPHA87-WINDOWS-QA-ACCOUNT-AUTHORIZATION.md), [ADB 경계 검토](RELEASE-004-ALPHA87-ADB-CHATGPT-REVIEW.md), [최초 부팅 예외 승인](RELEASE-004-ALPHA87-FIRSTBOOT-AUTHORIZATION.md)을 적용했다. 승인서의 `722063c`는 승인 전 검토 기준이며 현재 실행 기준은 위 최신 원격이다.

**새 표준 로컬 QA 계정 1개 생성 권한은 이미 승인됐다. 재승인 부족으로 중단한 것이 아니다.** 최신 순서 1~2에서 요구하는 사용자 직접 Windows UAC·보안 UI 암호 설정이 아직 완료 확인되지 않아 `INTERACTIVE_USER_ACTION_NEEDED`로 중단한다. Codex의 계정 생성 시도0·생성0, 암호 생성/수신/주입0이다. 사용자에게 PC에서 필요한 동작을 요청했으며 비밀값을 채팅으로 요청하지 않았다. 사용자 직접 생성이 별도로 이뤄졌는지 확인하기 위한 기존 계정 목록 조회도 하지 않았다.

승인서는 “사용자만 Windows의 대화형 보안 UI에서 계정 암호를 직접 입력·설정”, “대화형 계정 생성/관리자 UAC 권한 경계를 만족하지 못하면 계정 생성 0회, INTERACTIVE_USER_ACTION_NEEDED로 STOP”을 요구한다. UI 모듈 import만 수행했고 화면·접근성 트리 캡처, 계정 관리 화면 탐색, 클릭·키 입력, UAC 호출을 하지 않았다. **Windows에 안전한 UI가 없거나 관리자 권한이 거부됐다는 실측 결과가 아니다.** 필요한 사용자 입력 완료가 확인되지 않은 상태와 OS 오류를 구분한다.

## 실제 확인 결과와 후속 관문

| 순서 / 관문 | 실제 결과 |
|---|---|
| 최신 지시·기준 소스 | 위 원격 SHA ff-only 및 `npm run workspace:check` 통과: 1.1.9(88), v82 계보 유지 |
| 원격 보존 브랜치 | 앱88·runner·서버의 아래 고정 SHA 모두 원격 일치 |
| 기존 QA APK | 직접 읽기 전용 대조: **36,037,610bytes**, SHA256 **`5f7df0239b454f7536042ec6fdbae7a20b7a5f693013b1ad9f3de1f22d8dffdb`**, 승인값 일치 |
| APK signer·manifest | [기존 APK 준비 검증](RELEASE-004-ALPHA87-APK-PREP-RESULT.md) 보존. QA signer `928A9A6D7B5CAB5A2CE77B3662FFE8C2DC1FCB5F79F740D0A301AA5CEF985E80`, v2/v3, com.justspeak.app 1.1.8(87). 이번 도구 재검증·변환·키 생성0; 설치 전 재검증은 미도달 |
| 사용자 UAC·암호 설정 | **INTERACTIVE_USER_ACTION_NEEDED**. 계정 생성 명령/입력0, 관리자 승격 요청0. Git 권한용 도구 승인은 Windows 계정 UAC로 취급하지 않음 |
| 신규 표준 token/SID·CSIDL_PROFILE·ADB 기본 키 경로 | **NOT_REACHED**. 새 로그인 토큰/프로필을 확보하지 않았고 SID 원문·홈 경로를 기록하지 않음 |
| 기존 보호 폴더 OS 접근 DENIED | **NOT_REACHED**. 권한 검사/파일 열기/목록/해시 조회0. DENIED나 접근 가능으로 판정하지 않음 |
| 공개 SDK·APK의 QA 프로필 독립 사본 | **NOT_REACHED**, 복사0·다운로드0. QA 키/APKS 및 원본 소스/캐시 공유0 |
| 새 ADB endpoint·USB/mDNS/emulator 자동 탐색 차단 | **NOT_REACHED**, adb.exe/서버 실행0. 기존 5037 서버·기기 조회/종료0 |
| 신규 빈 AVD·첫 부팅 | 생성0, 부팅 **시도0/1·완료0**, 실패·자동 재시도0 |
| 앱 설치 전 실효 egress 검증 | **NOT_REACHED**, NAT/Wi-Fi/netsim/host/IPv4/IPv6/DNS 차단·관측 실행0 |
| 앱 설치·실행 | **NOT_RUN**, 각각0 |

기존 [ADB 홈 분리 미입증 결과](RELEASE-004-ALPHA87-FIRSTBOOT-QA-RESULT.md)는 보존한다. 같은 프로필에서 환경변수나 서버 포트만 바꿔 ADB를 재시도하지 않았다. 최신 새 계정 승인으로 **권한 문제는 해소됐지만 실제 계정/토큰 분리 증거는 아직 없다.** 첫 부팅의 기본 Android 시스템 통신 가능성을 허용한 예외 역시 유효하며 미소진이다. 이전 Gradle 격리 검사나 첫 부팅 전 네트워크 차단 요건으로 돌아가지 않았다.

## 오프라인 기능 QA

| 기능 | 판정 / 수행 횟수 |
|---|---|
| 질문노트 생성·수정 | NOT_RUN / 0 |
| 실제 마이크 녹음·재생 | NOT_RUN / 0 |
| 강제종료 후 노트·녹음 보존 | NOT_RUN / 0 |
| 완료된 읽기10회 및 미완료 제외 | NOT_RUN / 0/10 |
| 다시 말하기1회 및 중복 집계 방지 | NOT_RUN / 0/1 |

## 보존, 사용자 동작 및 제출

재개에 필요한 동작은 **사용자가 Windows의 대화형 보안 UI에서 QA 전용 새 로컬 표준 계정 1개를 만들고 필요한 UAC·암호 설정을 직접 완료하는 것**이다. Microsoft 계정 연결·관리자 QA 계정·기존 계정 재활용은 범위 밖이다. 암호·보안 질문 답·SID·개인 경로를 채팅/명령/환경변수/파일로 전달하지 않는다. 이 동작 완료도 후속 분리 관문의 PASS를 대신하지 않는다. 사용자 직접 계정 생성 성공 여부부터 확인해 중복 생성하지 않고 승인된 순서로만 재개해야 한다. 이번 제출 뒤 자동 재개·새 TASK 발행은 하지 않는다.

이번 변경은 이 보고서와 CURRENT뿐이다. 신규 계정/프로필/AVD/SDK 사본/로컬 raw log/실행 helper는 생성하지 않았다. 새 QA payload 논리 크기0bytes·파일0개, 삭제0bytes. 기존 증거·QA APK/APKS/키·캐시·AVD는 보존(C등급)하며 저장공간 전수 스캔/해시와 볼륨 확보량 추정은 하지 않았다. 원본·캐시의 현재 전체 용량과 볼륨 여유 변화는 이번 미측정이므로 비교 불가다. 최초 감사 삭제0 및 이후 승인 pilot의 기록을 바꾸거나 재실행하지 않았다.

고정 보존 대상:

- 앱88 `release/minimal-88-20261103 @ 0e632c59d775e072936044d5dce247ae74fb8cc2`.
- runner `release/isolated-play-signing-20261104 @ b48b187cc959e177dea71d8363c3daacdee7bfad`.
- 서버 `release/account-p0-completion-20261104 @ 8d31ca303c7ab3cc40b910c667c013d537d5f9bf`.

기존 계정·ACL·그룹·기본 adbkey·Flip5·다른 AVD·사용자 DB/녹음·Play key·DPAPI·Firebase 조회/변경0. 신규 AAB·Gradle·CI·서명·Play/Render 운영·실구매·유료 AI 실행0. 앱/runner 소스 변경0이므로 기존 앱/Gradle 테스트를 재실행하지 않았다. 제출 문서2개의 상대 링크31개·diff·민감정보 패턴 검사를 통과했다. 독립 검토에 따라 Codex 생성0과 사용자 직접 생성 여부 미확인을 구분하고, UI 모듈 import 외 조작0임을 명확히 했다. 정확히 두 파일만 커밋하고 일반 push/원격 SHA 확인 후 REVIEW로 종료한다. 제출 SHA는 Git 이력과 완료 응답으로 제공한다.

**Codex 계정 생성0; 사용자 직접 생성 완료 여부 미확인—재개 전 확인·중복 생성 금지. 최초 부팅0/1·88 AAB 서명0/1·Gradle 진단0/1·트랙 B 백업/복원 각0/1 미소진. 트랙 B·TASK-026/028 HOLD / APK_ARTIFACT_PREPARED 유지 / AAB_READY=false / PRODUCTION_NO_GO. 최종 PASS 처리0·다음 TASK 발행0.**
