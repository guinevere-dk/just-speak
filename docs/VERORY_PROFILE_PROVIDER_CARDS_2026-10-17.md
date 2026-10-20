# 프로필 로그인 선택·좌우 카드 — 2026-10-17

상단은 짧은 ‘로그인’ 버튼(min104dp)을 오른쪽에 정렬해 사진과 간격을 확보했다. 버튼은 인증을 실행하지 않고 가운데 팝업을 연다. 팝업에 흰색 둥근64dp 버튼/색상 Google 아이콘을 두고, 해당 아이콘 선택 때만 기존 Google 인증을 실행한다. 선택 목록으로 구현해 향후 제공자 아이콘 추가가 가능하다. 이번에 새 인증 제공자나 권한을 만들지 않았다. 닫기·Android 뒤로가기는 인증을 실행하지 않으며, 닫힌 팝업의 예전 선택 콜백도 차단한다.

아래는 왼쪽 플랜, 오른쪽 AI 횟수의 같은 너비 두 카드다. ‘구독 상태’ 라벨/가로 전체 행/구분선은 제거하고 구독 버튼은 카드 아래에 유지한다. 이름이 미정인 Free/Standard/Hard를 실제 상품으로 등록하지 않았다. 실제 서버 데이터 연결 전에는 ‘확인 전’/‘— / —회’를 표시한다. 새 플랜·가격·권한을 부여하지 않는다.

Google 아이콘은 공식 공개 자산을 변경하지 않고 앱에 포함했다. 출처와 안내는 assets/auth/README.md에 기록했다. 런타임 외부 이미지 요청은 없다.

실제 격리 DEV(emulator-5556/com.justspeak.app.dev)에서 일반 휴대폰 비율,320dp/큰 글자1.8의 두 카드 한 줄·팝업 열기/닫기·Android 뒤로가기 확인. 큰 글자에서는 세로 스크롤을 사용한다. 에뮬레이터 원래1680×2200/density320/font1.0 복원. 기존 APK 그대로 Fast Refresh 사용; 네이티브 빌드/설치/Play 업로드0건. 실제 Google 인증은 실행하지 않았다.

검증: TypeScript PASS, 관련3 suites/20 PASS, git diff --check PASS. UI 범위에 맞춰 관련 검사만 수행했으며 이번에 전체 테스트를 재실행하지 않았다. 이전 전체158 suites/1780 PASS는 이전 compact UI 기준이다. 기존 의존성·DB·오디오·계정 소유권 변경 없음. Flip5/Fold8·복원·실결제·새 권한·운영 변경0건. 실제 구독/횟수 연결3·4번과 묶음 실기기 확인은 남아 있다.

근거: .local-beta/profile-cards-20261016/verification.json, tests.log, typecheck.log; .local-beta/flows-20261016/profile-cards-short-login.png, profile-provider-popup.png, profile-cards-small.png.
