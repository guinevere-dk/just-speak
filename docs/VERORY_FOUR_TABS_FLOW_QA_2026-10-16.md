# VERORY 일반 4탭 기능·사용성 점검 — 2026-10-16

사용자 지시: 개발 앱에서 예시 기록이 있는 1번(노트·대본·녹음·연습 저장·단어장·재시작)과 2번(뒤로가기·녹음 이동·화면/글자/키보드·오류 재시도)을 실행하고 발견한 문제를 수정한다.

## 실제 완료 — DEV 에뮬레이터

대상은 emulator-5556 / com.justspeak.app.dev. 별도 guest 저장 공간에 DEV 버튼을 명시적으로 눌러 예시 노트2개·답변3개·합성 원본 오디오2개를 추가했다. 실제 계정이나 개인 백업을 사용하지 않았다. 예시 대본/표현은 DEV SAMPLE·예시 데이터로 구분하며 임의 입력을 AI로 분석한 결과가 아니다. 기본 앱 시작에서는 예시를 자동 추가하지 않는다.

- 노트 목록·동일 의도 답변2개 사이 이동·기준 대본 열기.
- 합성 원본 오디오의 재생 상태 확인. 재시작 후에도 다시 재생됨.
- PC 마이크 입력을 끈 에뮬레이터에서 실제 Android MediaRecorder로 녹음. 말하기1회·읽기1회 저장. 취소·이동한 녹음은 횟수에 추가되지 않음.
- 녹음 중 Android 뒤로가기/탭 이동에서 일시정지·확인창, 머무르기·이동 각각 확인.
- 단어장 표현 → 정확한 출처 답변 → Android 뒤로가기 → 단어장 복귀.
- DEV 전용 다음 조회1회 오류 주입 후 실제 노트 재시도 버튼으로 복귀.
- 실제 녹음 저장 뒤 화면 조회만 실패시킴. 저장 성공 안내와 읽기 전용 ‘저장 결과 다시 확인’으로 읽기1회 표시. 추가 저장 없이 복귀.
- 프로세스 force-stop 후 재실행해 노트2/답변3/읽기1/말하기1 유지. 지난 연습의 저장 파일 재생에서 진행1초/총43초 표시 확인. 사람의 말소리·발음 품질을 검증한 결과는 아니다.
- 320×640dp·글자180%에서 노트/단어장/4탭/검색 키보드 확인. 키보드 위 탭이 유지되고 다른 탭에서 키보드가 닫힘.
- 점검 뒤 원래 에뮬레이터 표시 설정(1680×2200px·density320·font1.0) 복귀, 넓은 화면4탭 확인. PC 마이크 연결은 끈 상태로 보존.

## 발견해 수정한 사항

1. 작은 화면·큰 글자에서 듣기2개+연습 버튼을 한 줄로 놓아 연습 버튼이 화면 오른쪽으로 밀림. width<360dp 또는 fontScale>=1.3이면 세로 배치하며 듣기 터치 영역을 최소44dp로 보완했다. 실제 같은 조건에서 세 버튼 모두 화면 내부87~753px로 확인했다.
2. 답변 목록의 주제·날짜·답변 개수가 큰 글자에서 잘림. 메타데이터 줄바꿈으로 날짜와 답변2개가 모두 표시됨을 확인했다.
3. 연습 DB 저장 성공 뒤 onSaved 화면 조회 실패가 저장 실패로 안내될 수 있었다. 저장과 조회 결과를 구분하고, 기록을 다시 쓰지 않는 조회 재시도를 추가했다. 오류 중 ‘한 번 더’는 잠시 막아 먼저 저장 결과를 확인하게 했다.
4. 이동 안내의 ‘녹음은 지워집니다’는 scoped 녹음 파일 보존 정책과 맞지 않아 ‘기록에 추가되지 않아요’로 바꿨다. 이동 취소는 ‘머무르기’, 녹음 완료 취소는 ‘취소’로 표시해 일시정지 상태와도 일치시켰다.

## 코드·합성 검증 완료

TypeScript PASS, 전체156 suites / 1762 PASS / 2 intentional skips / 0 FAIL. 실제 계정·프로덕션에서 예시 로더 진입 차단, 기존 자료 비변경·반복 로드 멱등성, 저장 후 조회 재시도의 중복 저장 방지, 진짜 저장 실패 시 녹음 보존을 포함한다. 실제 저장 실패 자체는 합성 검사이며 기기 저장소를 손상시켜 시험하지 않았다. DB 스키마·기준 대본 덮어쓰기·연습 집계 규칙·모델/프롬프트·보안 정책은 변경하지 않았다.

## 내부 테스트 묶음 후보 — 로컬 완료 / 미배포

기존 v35 후보731b0dba를 보존하고 위 수정 포함 v35를 한 번 로컬 재빌드했다.

- 파일: `.local-beta/internal-play-transfer/four-tabs-flow-v35-20261016/VERORY_internal_v35_flow_1200cb7c.aab`
- package com.justspeak.app / versionCode35 / DEBUG=false / localFastDev=false / transfer+internalCanary=true.
- SHA256: `1200cb7ca61188b7ef3bd995dc2a4c634f3910a1dd85d41aad399c8416dfbf0a`
- 25,899,199 bytes / 기존 upload signer E7E31AC2D7A1A7BE2B11A9BBC8B5528990408E41563C29881FF81B704C4885E0 검증.
- 실제 HBC에 practice-refresh·note-script-actions 확인. DEV 예시/오류 주입 marker·DEV SAMPLE 대본·synthetic-tone asset 제외 확인.
- Play 업로드·출시0건. 기존 release15 빈 초안 및 마지막 Console 제공34 기록은 이번 작업에서 다시 조회/변경하지 않았다. 이전 자동 승인 검토가 v35 출시의 명시 승인을 요구한 상태는 유지한다.

## 남은 실제 기기 검증

사용자 승인을 받은 묶음 내부 출시 후 Flip5에서 복원 자료의 일반4탭 접근·연습 저장·재시작 유지 확인이 남는다. DEV 에뮬레이터 결과를 Flip5 개인 자료 검증으로 대신하지 않는다. 이번 작업의 물리 기기 조작·개인 자료 가져오기·복원 반복·실결제·판매 활성화·Render 변경은0건이다.

증거: `.local-beta/flows-20261016`, 사본 `C:\Users\Guiny\Documents\ChatGPT\just-speak\artifacts\verification-20261016\four-tabs-flow`. 핵심 이미지는 small-large-font-controls-overflow-visible(수정 전), small-large-font-controls-fixed, small-large-font-metadata-fixed, small-large-font-keyboard, saved-but-refresh-failed, practice-refresh-success, cold-restart-records, cold-restart-saved-practice-playing.