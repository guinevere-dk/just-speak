# 답변노트 최근 기본·주제 폴더 — 2026-10-17

처음 열 때 최근 보기/최근 답변순이 기본이다. 화면 내에서 사용자가 주제별/정렬을 직접 선택한 상태는 유지하고, 다른 탭에서 돌아왔다고 강제로 초기화하지 않는다. 주제별 보기는 폴더 아이콘·주제명·답변 개수의 카드형 폴더다. 휴대폰은2열, 넓은 화면의 기본 글자는3열, 큰 글자에서는2열과 자연스러운 줄바꿈/세로 스크롤을 사용한다. 폴더 요약의 읽기/말하기 숫자는 덜어내고 실제 노트 카드·기록에는 그대로 유지한다.

기존 주제 분류·노트/답변 ID·정확한 답변 컨텍스트·정렬·검색·녹음은 변경하지 않았다. 데이터 이동이나 재분류가 아닌 표시 변경이다.

실제 DEV(emulator-5556/com.justspeak.app.dev) 재시작 후 최근 선택 true/노트2/답변2+1 확인. 주제 폴더 좌우 배치·집 폴더 열기·최근 복귀 확인. 320dp/글자1.8에서도 최근/폴더 확인, 원래1680×2200/density320/font1.0 원복. Fast Refresh 사용으로 네이티브 빌드/설치0건. Flip5/Fold8·복원·AI·실결제·Play/서버 배포0건.

TypeScript PASS, 관련4 suites/48 PASS, git diff --check PASS. 이번 UI 범위의 관련 검사이며 전체 테스트 재실행은 하지 않았다. 근거는 .local-beta/notes-folders-20261017/verification.json, tests.log, typecheck.log; 화면은 .local-beta/flows-20261016/notes-recent-default.png, notes-topic-folders.png, notes-folder-open.png, notes-recent-small.png, notes-folders-small.png.

## 최근 카드 2줄·최종 문구 — 2026-10-17 00:15 KST

첫 줄은 [집/여행 라벨] 제목 / 오른쪽 답변 N, 둘째 줄은 최근 MM.DD / 오른쪽 읽기 N · 말하기 N. ‘개/회’와 ‘최근 답변’ 문구를 제거하고 폴더 답변 개수도 답변 N으로 통일했다. 기본 글자에서는 긴 제목을 한 줄 말줄임으로 표시하며 전체 제목은 접근성 라벨과 상세에 유지한다. 글자 크기1.3 이상에서는 제목을 자르지 않고 카드가 늘어난다.

DEV 일반 휴대폰 비율에서 2줄/약76.6dp 실측,320dp/글자1.8에서 라벨·전체 제목·숫자 표시 확인. 에뮬레이터 원래 화면 원복. TypeScript PASS, 관련3 suites/32 PASS, diff check PASS. 이번 UI 변경의 관련 검사이며 전체 재실행 없음. 데이터/빌드/설치/실기기/배포 변경0건. 근거 .local-beta/notes-compact-20261017/{verification.json,tests.log,typecheck.log}; 화면 .local-beta/flows-20261016/notes-compact-labels.png 및 notes-compact-labels-small.png.
