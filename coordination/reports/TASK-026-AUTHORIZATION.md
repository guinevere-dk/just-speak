# TASK-026 사용자 승인 범위 — 2026-11-01 KST

**APPROVED FOR ONE-SHOT PUBLIC PHYSICAL STAGING + ONE DISPOSABLE DEBUG BUNDLE**

사용자는 직전 ChatGPT의 공개 파일 격리 복사 1회 및 Debug 빌드 1회 승인 요청에 **"응 승인한다. 어디까지해야 공개로 배포할 수 있는거냐"**라고 답함. 따라서 두 동작을 승인한 것으로 기록하되, 사전 GO 조건 검증 후에만 실행. 권한 없는 작업이나 보안 우회를 승인한 것은 아니다.

승인 소스/콘텐츠: TASK-025 구현 a217d7fab1a7ee3c63e6be0ce37d87fb1348a513, manifest f240a08dd9507729c3c1196ba9f0f8e3335866ee1f5b4022da2b8e970d191910, RN policy 13497bd2f90cca89ff5d16d9de927ccec3efe70b4529daf9cc600a465559f0b1, lock 5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997. **14,918 files / 157,969,783 bytes**, 각 파일의 relative path/kind/bytes/SHA가 동일한 경우만.

신규 root: **C:\b\t025-a217d7f-f240a08d**. 복사 최대1회/동시 claim·원본 보호·절대 경로·ACL/reparse·독립 SHA 확인. 존재/안전 불명확/입력 drift면 STOP, 다른 root 자동 지정 금지.

Debug: staged root 안에서 disposable Debug key와 :app:bundleDebug 최대1회, package com.justspeak.app 1.1.9(88), ARM64, 기능 flag OFF. 기존 설치 도구와 offline 입력만. **무료 공개 Gradle/Maven을 포함한 추가 다운로드도 승인되지 않음**. 필요한 도구 없으면 중단.

Play upload key/DPAPI/Firebase private·실계정/결제/실기기/Render/운영·삭제·Play 업로드/게시·Release AAB는 미승인. 단발 Debug 성공도 SIGNED_PLAY_AAB=false, PLAY_UPLOAD=false, PRODUCTION_GO=false, NO_GO_SIGNING_WRAPPER, BLOCKED_RELEASE_PATH를 바꾸지 않는다.

READY/구현/보고 commit으로 Git HEAD가 달라져 재핀한다면 검토된 **실제 파일14,918개의 bytes-for-bytes 불변**을 전부 증명해야 하고, 위 콘텐츠 변경은 추가 승인 전 실행 불가.
