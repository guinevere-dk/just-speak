## v41 실제 신고 연결·내부 테스트·Flip5 반영 완료 — 2026-10-18

최신 사용자 승인으로 신고 전용32-byte 키1개를 생성해 기존 전용 Render 서비스의 Secret File verory-ai-reports.hex에 저장했다. 기존 인증/Integrity/Publisher/구독 키는 재발급·교체하지 않았으며 내용은 채팅/로그/저장소에 출력하지 않았다. 환경변수3개만 merge로 설정했다: VERORY_AI_REPORTS_ENABLED=1, VERORY_AI_REPORT_KEY_FILE=/var/data/verory-account-verification/secrets/verory-ai-reports.hex, VERORY_AI_REPORT_TTL_MS=7776000000. 검증된 배포 commit7ace7edf4ba0a77a8d6f4a0897c00b0730ec2ec2로 build command를 고정했다. 최초 배포 dep-dba7vj2jnfac73enbafg가17:14:44KST live, 재시작 검증 배포 dep-dba8543bc2fs73ae3ib0가17:26:27KST live다. billing-only, AI 비활성, 허용 계정1/설치1 및 기존 서비스 자원은 유지했다. 기존 인증/Publisher/구독 private파일 inode24/25/26 보존과 모든 private파일0600/소유권/단일링크/regular 검증, 신고 DB0600을 실제 확인했다.

v41은 내부 테스트 release20 ‘41 - VERORY reporting and focused practice UI’로17:18KST 게시했으며 Console의 실제 상태는 ‘내부 테스터에게 제공됨 / 검토되지 않음’이다. 기존 ‘개발자만’2명 선택/다른 그룹6명 미선택 및 참여 링크 https://play.google.com/apps/internaltest/4700984984265510346 를 유지했다. 지원 기기 감소0, 새 Android 권한0. 최종 AAB SHA256 04765aa4b4f1cd5ed303e91cb676d43998005fb4ee5703e23c6febf90e055b0d, 로컬 소스179개 일치/DEV·서버·개인자료 번들0 확인. 경고1개는 기존 가독화 파일 안내였다. 프로덕션/판매 활성화는 하지 않았다.

Flip5 SM-F731N만 Google Play 업데이트했다. 실제 versionCode41, installer com.android.vending, lastUpdate17:19:15, 최초 설치2026-10-15 07:02:15 유지. 삭제/재설치/초기화/복원 없이 실제 화면에 새 검색창과 신고 전송 기능을 확인했다. 기존 예시 AI 결과는 신고를 표시하지 않는 기존 정책을 유지하며 다른 기존 결과의 신고 창에서 ‘기타’ 사유를 선택하고 결과 내용 미포함으로 QA 신고1건을 보냈다. 앱 접수 확인, 서버 수신함1건·발췌0자·90일 만료 설정 및 운영자 조회/복호화 확인을 교차 검증했다. 같은 창 재열기에서 접수 상태를 유지하고 전송 버튼이 다시 나오지 않았으며, 실제 서버 재시작 후 동일 접수증/내용/보관 시각과1건이 보존됐다. 기존 원문·음성·표시 결과 내용은 첨부하지 않았다. 신고는 전용 암호화 수신함을 운영자가 확인하는 방식이다.

Flip5 목록 끝까지 관찰해 기존 노트 유형7개, 재시작 후 실제 새로고침한 Free3/3을 확인했다. 개인 제목/이메일/원문/녹음/암호/토큰/키 값은 보고서에 보관하지 않았고 점검용 임시 UI XML도 정리했다. 신규 대화형 로그인/실제 AI 생성/결제/복원/계정 삭제/테스터 변경은 미실행이다. 90일 경과 후 정리는 코드·합성 검증이며 실제90일 경과 실험으로 보고하지 않는다. 기존 LIVE와 구독 초안/판매 상태는 변경하지 않았다.

코드 검증: 앞선 신고 관련8묶음136 PASS, UI 관련6묶음70 PASS, 타입 검사 PASS. 실제 완료/검증 범위는 `.local-beta/report-release-20261018/summary.json`, `server-runtime-final.json`, `actual-receipt.json`, `receipt-after-restart.json`, `phone-ui-history.jsonl`, `phone-note-count.json`, `phone-install-v41.json`, Play/Render PNG/TXT에 기록했다. 현재 승인 범위의 사용자 입력 대기는 없다.

# VERORY 전체 UX·UI 검토 — 2026-10-17

## 신고 선택 후 흐름·피드백 설명 정리 — 2026-10-18

확인: 신고의 “연결 준비되지 않음”은 낡은 문구만 남은 문제가 아니다. 현재 내부 테스트 클라이언트의 `AccountExperience.aiReportsAvailable()`는 `aiReportsEnabled===true`와 canary 아님을 함께 요구하며, ProfileApp의 기본 구성은 연결 canary다. 현재 화면은 전송 불가 상태인데도 사유·첨부 선택지를 보여주고 전송/닫기 버튼을 긴 ScrollView 아래로 밀어 사용자가 선택 뒤 진행할 수 없었다. 이번 작업에서 실제 서버 환경/키를 조회하거나 가드를 우회·활성화하지 않았다.

구현 완료: 전송 불가 시 선택지/첨부/전송 버튼을 숨기고 상태 안내와 항상 보이는 닫기(X)만 표시한다. 전송 가능한 구성에서는 사유 선택 → 결과 내용 포함 여부(기본 미포함, 선택 시 미리보기) → 고정된 “신고 전송” → 동일 요청의 서버 접수증 확인 → 접수 상태/닫기 순이다. 사유 선택만으로 전송하지 않는다. 전송·닫기를 스크롤과 분리했고, 완료 후 다시 열어도 접수를 다시 전송하지 않는다. 불확실한 응답 재시도는 기존 동일 요청 ID/본문을 유지하며 stale 전송 동작도 현재 가용성을 재확인한다. 발음·억양 설명 문장은 분석/빈 피드백/피드백 카드3군데에서 제거했다. AI 생성·오류 가능성 안내, 평가 범위와 모델/프롬프트는 유지했다.

검증 완료: 관련5묶음34 PASS/실패0, 최종 TypeScript PASS. 로컬 HTTP/암호화 SQLite/합성 자료로 사유·선택 첨부·인증·실패·멱등성·접수증·계정/문맥 변경을 검사했다. DEV360dp 및320dp/글자140%에서 닫기/전송이 모두 화면 안에 있고 본문 스크롤 전후 위치가 같음을 확인했다. DEV 미리보기는 전송 요청 시 무조건 거절하며 SDK/네트워크/DB/가짜 접수증을 사용하지 않는다. 실제 신고·개인자료 업로드·Flip5/Fold8 조작·Play/Render 배포는 하지 않았다. 화면 설정은1680x2200/밀도320/글자1.0으로 복원했다. 확인 시각 2026-10-18T15:57:48.370242+09:00.

남은 출시 준비: 실제 신고 접수 활성화는 미완료다. 코드에는 인증된 신고 경로와 선택적 암호화 수신함이 있으나 운영 준비 상태는 이번에 조회하지 않았다. 안전한 전용 수신함 설정/보존/검토 절차와 승인된 클라이언트 가용성 구성을 확인해야 한다. 현재 canary 가드·서버/키 설정을 바꾸거나 문구만으로 접수 성공을 표시하지 않는다. 이번 UI 정리는 앞선 로그인 정리와 다음 묶음 업데이트에 포함하며 아직 휴대폰 적용 전이다.

근거: `.local-beta/report-feedback-ui-20261018/`의 `summary.json`, `tests.json`, `layout-verification.json`, PNG/JSON, `task-only.diff`, 수정 전 `before/`. DEV 신규 `ReportSafetyPreview.tsx`는 다음 릴리스에서 다른 DEV 도구와 함께 번들 제외 여부를 확인한다.

## 로그인 필수 정책에 맞춘 Guest 안내·토스트 제거 — 2026-10-18

사용자의 최신 승인 반영: 로그인해야 녹음할 수 있는 현재 정책에 불필요한 기록 연결/분리 확인창, 설정의 Guest 안내, 로그인 전 Guest 건수/연결 정책 조회를 제거했다. v40에서 추가했던 완료 토스트와 registry→coordinator→controller→앱 루트 알림 전달, DEV 토스트 미리보기, 사용하지 않는 Guest UI 속성/메서드도 제거했다. 연령/인증 안전 절차 뒤 로그인 성공 시 일반 화면으로 진입한다. 구버전 미귀속 기록을 보존하는 원자적 내부 연결, 후속 계정 분리·소유권 검증, 영구 녹음 및 백업 전용 처리는 유지했다. DB 스키마나 개인자료를 변경하지 않았다.

코드·합성 검증 완료: 관련6묶음115 PASS/실패0, 최종 TypeScript PASS. 실제 SQLite·합성 녹음으로 구버전 최초 연결/재시작/계정 전환/취소/실패/롤백/소유권 및 백업 컨트롤러 경계를 확인했다. DEV 시작 화면에서 제목·슬로건·로그인 버튼과 추가 기록 안내 부재를 확인했다. 확인 시각 2026-10-18T15:47:06.061147+09:00.

배포 상태: 이번 정리는 새 AAB 업로드/Play 출시/Render 변경 없이 다음 묶음 업데이트용 코드로 준비했다. Flip5/Fold8 조작·실제 로그인/개인자료 연결·복원·삭제/초기화·유료 호출은 미실행이다. 앞서 출시한 v40에는 토스트가 포함돼 있으며 이 정리가 기기에 적용됐다고 보고하지 않는다. 기존 내부 테스트의 현재 상태를 이번 작업에서 새로 조회하거나 바꾸지 않았다.

다음 빌드 주의: v40 소스와 비교 시 `src/ui/accountRecordNotice.ts` 삭제는 이번 승인된 의도적 변경이다. 이전 v40 후보 검증의 필수 파일 목록에서 이 모듈을 제거하고 로그인/계정 경계가 최신 소스로 묶였는지 확인한다. 삭제된 파일을 옛 산출물에서 복원하지 않는다.

근거: `.local-beta/login-flow-cleanup-20261018/`의 `tests.json`, `summary.json`, `task-only.diff`, 수정 전 `before/`, DEV 로그인 PNG/JSON. 초기 검사에서 이전 화면 API 참조와 잘못 지정한 검사 경로를 정리한 뒤 최종115 PASS와 타입 PASS를 확인했다. 이전 실패 결과는 `tests-first-attempt.json`으로 보존했다.

## v40 최초 로그인 기록 연결 간소화·실기 반영 대기 — 2026-10-18

사용자 승인2번 구현 완료: 첫 로그인 계정에 아직 귀속되지 않은 기존 기록은 별도 확인창 없이 기존 원자적 연결 정책으로 이어 사용한다. 소유권 저장 완료·SDK 동일 계정 재확인·현재 세션 게시가 모두 끝난 뒤에만 “기존 기록을 계정에 합쳤습니다.” Android 토스트를 표시한다. 로그인 화면이 전환 중 해제돼도 앱 루트 소유 알림이 동작한다. 빈 기록·취소·인증 실패·저장 롤백·계정 불일치에는 성공 알림이 없고 재로그인·재시작·다른 계정에서는 반복되지 않는다. 기존 소유권 정책·DB 스키마·음성 경로·무료 횟수 규칙을 바꾸지 않았다. 최초 연결 대상이 아닌 남은 Guest 자료의 분리 보존 안내는 유지한다.

실제 출시 완료: `com.justspeak.app` v40, release19, `40 - VERORY first login record connection`, 기존 내부 테스트에 게시했다. Console 실제 상태 “내부 테스터에게 제공됨”/활성, 게시14:56 KST, 검토 “검토되지 않음”. 테스터·국가·판매 설정 변경0. 확인 시각 2026-10-18T15:02:05.201243+09:00. AAB SHA256 `8c164a771682ccac45482a877fc4156be39e378a50b73d2fe26568e38f9afcbb`. 고정 소스383개·번들 로컬 소스180개 일치, 기존 업로드 서명 일치, 새 Android 권한0, 서버/DEV/개인DB·백업·키 포함0.

코드·합성 검증 완료: 관련4묶음106 PASS/실패0, 최종 TypeScript PASS. 실제 SQLite·합성 음성 원본으로 첫 연결 성공/취소/실패/롤백/동시성/계정 전환/재로그인과 알림 순서를 확인했다. DEV Android에서 실제 네이티브 토스트를 확인했으며 미리보기는 소유권 연결·SDK 인증·통신을 하지 않는다. 개인자료 최초 연결을 실기에서 실행한 것으로 보고하지 않는다.

실기 반영 대기: Flip5 설치는 Google Play v39다(2026-10-18 14:59:49 KST 설치 메타데이터). 15:00 KST까지 정상 상세 화면 재진입 후에도 Play 버튼은 “열기”이며 v40 업데이트 버튼이 없다. 배포 반영 지연은 가능성이며 정확한 원인은 미확정이다. 최초 설치 시각 `2026-10-15 07:02:15` 유지. 이 작업에서 Flip5 로그아웃·삭제·재설치·초기화·개인자료 연결/복원·음성 전송·AI·결제·Render 배포·프로덕션/판매 활성화는 하지 않았다. v40 설치·개인자료 첫 로그인은 아직 미실행이다.

근거: `.local-beta/internal-v40-20261018/`의 `release-actual.json`, `candidate-verification.json`, `source-freeze.json`, `phone-latest.json`, Console PNG/텍스트; `.local-beta/first-login-notice-20261018/`의 `tests.json`, `summary.json`, `task-only.diff`, `before/`, DEV 토스트 PNG. 참여 링크 https://play.google.com/apps/internaltest/4700984984265510346 .

## v39 UI 수정·Flip5 업데이트 확인 — 2026-10-18

실제 완료: `com.justspeak.app` v39를 기존 내부 테스트에 출시했다. release18, `39 - VERORY profile and age fixes`, Console “내부 테스터에게 제공됨”/활성, 게시 14:38 KST, 검토 “검토되지 않음”. 기존 테스터·국가 설정을 변경하지 않았다. Flip5 Google Play 업데이트 후 versionCode39, 최초 설치 시각 `2026-10-15 07:02:15` 유지, 프로필 Free/피드백3/3, 작은 새로고침 아이콘 및 조회1회 뒤3/3 정상 복귀, 기존 답변노트7개 목록/일반4탭 진입을 확인했다. 확인 시각 2026-10-18T14:43:41.545746+09:00. Play가 처음에는38을 제공해38→39 순으로 업데이트됐으며 삭제·재설치·초기화는 하지 않았다.

수정: 연령 모달에 네이티브 안전 여백 적용; 프로필 큰 연결/재확인 버튼을 피드백 카드의 접근성 이름이 있는44dp 아이콘으로 대체(동의 화면은 유지); 오류 상태의 명시적 재시도는 거절된 캐시 세션을 재사용하지 않고 서버 세션을 새로 교환한다. 사용자 요청2번은 의견 확인 전이므로 기존 기록 연결 선택창을 유지했다. 추천은 최초 계정에 아직 귀속되지 않은 기록만 원자적으로 연결한 뒤 성공 토스트를 표시하는 방식이다. 다른 계정 소유 자료는 자동 병합하지 않는다.

검증: 관련8묶음128 PASS/실패0, 최종 TypeScript PASS. DEV360dp 및320dp/글자140%에서 연령 창 상단 겹침 해소와 작은 재시도 UI를 실제 렌더링으로 확인하고 에뮬레이터 표시 설정을 복원했다. v39 번들 소스179개/고정 소스382개 일치, 기존 서명 일치, 새 Android 권한0, 서버/DEV/개인DB·백업·키 포함0. AAB SHA256 `d2a1ba2e3ed258825f9c9ff35a34cd20df4d168229c96a4096d92be045e7fbec`.

한계: 최초 화면의 계정 조회 실패 원인은 미확정이다. 서버 공개 준비상태200, 수정 적용 전 v36 재실행만으로도 Free3/3이 복구됐다. 서버 로그 브라우저 접근은 거절돼 우회하지 않았다. 새 로그인/연령 입력을 Flip5에서 반복하지 않았고, 연령 모달 레이아웃은 DEV에서 검증했다. 실제 녹음 전송·AI·결제·복원·개인자료 변경·Render 배포·프로덕션 게시·판매 활성화는 미실행이다.

근거: `.local-beta/internal-v39-20261018/`의 `release-actual.json`, `candidate-verification.json`, `source-freeze.json`, `phone-latest.json`, `phone-ui-history.jsonl`, `play-v39-provided.png`; `.local-beta/profile-feedback-fixes-20261018/`의 `summary.json`, 검사 JSON, 화면 PNG, `task-only.diff`, 수정 전 `before/`. 참여 링크 https://play.google.com/apps/internaltest/4700984984265510346 .

## v38 내부 테스트 출시·실기 확인 대기 — 2026-10-18

실제 완료: 최신 변경을 묶은 `com.justspeak.app` v38을 기존 내부 테스트에 업로드·출시했다. Console의 실제 상태는 “내부 테스터에게 제공됨”, 트랙 활성, 검토 상태 “검토되지 않음”이며 정식 심사 완료/프로덕션 출시로 해석하지 않는다. 출시명 `38 - VERORY login and saved feedback`, release17, 확인 시각 2026-10-18T13:22:15.045160+09:00. 기존 선택 ‘개발자만’2명과 참여 링크 https://play.google.com/apps/internaltest/4700984984265510346 을 유지했고 테스터·국가·판매 설정을 바꾸지 않았다.

포함: 로그인 필수 시작 화면(제목·슬로건·로그인), 말하기/답변노트/단어장 공통 계정·피드백 상단과 조회 중 높이 고정, ‘피드백’ 문구 통일, 로컬 저장 녹음의 명시적 피드백 요청/재시도·결과 복구, 새 백업 복원 시 정규 답변/녹음 연결 유지. 과거 불명확한 ID의 자료를 자동 수정하거나 개인 데이터를 복원하지 않는다. 실제 AI·결제 제한과 계정·기기 허용 목록은 유지한다.

검증: 고정 소스382개/실제 번들 로컬 소스179개 일치, 기존 업로드 서명 일치, 추가 Android 권한0, debuggable/allowBackup=false, 서버/DEV 미리보기/개인DB·백업·키 파일 포함0. AAB SHA256 `c64f94f16659e44c56436b630c5daa773f1bbaf4c7472adaae938bffdbf018b8`, 26,008,834 bytes. 직전 DEV 관련104 PASS/타입 검사와 복원 관련68 PASS에 더해 배포 안전10묶음114 PASS를 확인했다. source-freeze 이후 실제 빌드 코드가 바뀌지 않았음을 재검증했다. 빌드 성공만으로 출시 완료를 선언하지 않고 Console 제공 상태를 확인했다.

실기 대기: 2026-10-18T13:16:38.310035+09:00 읽기 전용 설치 메타데이터에서 Flip5는 Google Play v36, 최초 설치 2026-10-15 07:02:15다. 화면/계층/입력값을 수집하거나 앱 삭제·초기화·재설치/복원을 하지 않았다. 사용자가 Play에서 v38 업데이트 후 인증 입력을 마치고 일반 화면 준비를 알려야 실기 화면을 확인한다. 업데이트 뒤 설치 버전/출처/최초 설치 시각과 기존 자료·일반4탭·프로필/로그인·상단 표시를 확인할 예정이다. 실제 로그인·피드백 전송·결제 검증 완료로 보고하지 않는다. Fold8은 사용하지 않았다.

근거: `.local-beta/internal-v38-20261018/`의 `release-actual.json`, `candidate-verification.json`, `source-freeze.json`, `release-safety-tests.json`, `phone-before.json`, `play-v38-provided.png`, `review-and-status.json`. 후보 AAB는 같은 폴더 `VERORY_v38_login_and_saved_feedback.aab`이며 Flip5에 adb로 설치하지 않는다.

## DEV 출시 전 UI 확인·조회 중 높이 보완 — 2026-10-18

실제 DEV 화면 확인 완료: 첫 로그인 제품 영역의 제목·슬로건·로그인 버튼, Google 아이콘 팝업과 닫기, 말하기·답변노트·단어장의 공통 상단, 프로필 중복 상단 없음, 최근 기본 보기와 검색 키보드 전후 고정 상단. 별도 DEV 표시 미리보기에서 기존 실제 구성요소로 합성 계정 이름/메일·3/0회·조회 중·실패/재시도와 서비스 미연결 피드백 차단을 확인했다. 계정 예시는 `qa@example.invalid`이며 실제 계정/무료 권한/서버 연결이 아니다. 미리보기는 실제 Guest vault를 재분류하지 않고 AccountExperience/인증 제공자를 주입하지 않아 요청 시 로컬 작업/전송보다 앞에서 차단된다. 새 음성/분석 자료를 생성하지 않았다.

확인 중 발견한 문제 수정: 조회 중 작은 스피너로 바뀌면 횟수 표시 높이가 줄어 본문이8dp 움직였다. 공통 상단의 값 영역에 글자 배율을 반영한 최소 높이를 예약했다.360dp/글자100%에서3회/0회/조회 중/실패 모두 `[0,359][720,501]`,320dp/글자140%에서 모두 `[0,424][640,600]`으로 확인했다. 기존 계정·횟수·동의·서버·구매 정책은 변경하지 않았다. 파란 DEV 도구와 상태 전환 버튼은 제품 화면이 아니다.

검증: 관련8묶음 104 PASS, 실패0, 최종 TypeScript PASS. 미연결 미리보기의 요청이 로컬 작업·제공자 호출·성공 콜백을 실행하지 않는 검사도 포함했다. 에뮬레이터 크기1680x2200/밀도320/글자1.0으로 복원했고 마이크 권한false/호스트 음성입력OFF를 유지했다. SDK 실제 로그인·개인 녹음 전송·유료AI·실제 구매/결제·서버/Play 배포·Flip5/Fold8 조회나 조작은 실행하지 않았다. 최신 개발본의 Flip5 실기 확인은 내부 업데이트 후 남아 있다. 의존성/네이티브 변경이 없어 Expo 의존성 검사를 반복하지 않았다.

근거: `.local-beta/pre-release-ui-check-20261018/`의 `summary.json`, `tests.json`, `tests.log`, `final-typecheck.log`, `height-verification.json`, `height-verification-320-large.json`, 각 화면 PNG/JSON. 수정 전 파일은 `before/`, 이번 작업만의 변경은 `task-only.diff`에 보관했다. 사용자용 확인 이미지 사본은 기존 작업 공간 `artifacts/pre-release-ui-check-20261018/`에 있다.

## 복원된 로컬 녹음 피드백 추가 점검 — 2026-10-18

원인 재현: 기존 복원은 녹음과 답변의 ID를 각각 `tr_*`로 새로 만들었다. 그 결과 원본의 `local_learning_<audioId>` 관계가 깨져, 새로 복원한 음성 전용 답변은 엄격한 기존 피드백 준비·실행 검사와 UI 진입 조건을 통과하지 못했다. 합성 백업을 실제 SQLite와 계정별 파일 저장소로 복원하는 검사에서 수정 전 실패를 재현했다.

보완: 원래 ID와 음성 ID가 정규 관계이고, 전사·생성 결과·연습 연결이 없는 미처리 로컬 답변에 한해 복원 시 새 음성 ID에 맞는 새 답변 ID를 매핑한다. 양쪽 ID는 모두 새 값이며, 길이/중복 검사를 통과해야 한다. 모든 외래키는 같은 매핑을 사용한다. 원래 형태가 불명확한 과거 `tr_*` 답변이나 이미 피드백이 있는 답변에는 적용하지 않는다. 소유 계정·실제 파일·ID 일치·영구 제출 기록·파이프라인·UI의 검사를 제거하거나 완화하지 않았다. 이전 자동 승인 거절안은 사용하지 않았다. 운영 코드 변경은 `src/accounts/learningTransfer.ts` 한 파일이다.

코드·합성 검증 완료: 관련9묶음 68 PASS / 실패0 / 제외0, 최종 TypeScript PASS. 정규 로컬 녹음의 복원 후 요청과 같은 행 보완, 원본 파일/최초 이야기/선택 대본/연습 횟수 보존, 저장 실패 후 재시작에서 저장된 결과만 반영, 중복 복원 시 제출 작업 불변, 다른 계정/오래된 세션/다른 녹음으로 바꾼 연결의 차단, 연속 두 번 백업·복원,0회에서 정확한 기존 작업의 결과 확인, 복원 도중 실패의 전체 롤백을 확인했다. 기존 실제 Java 암호화/아카이브·SQLite 통합 합성 검사도 통과했다. 원본 개인 녹음과 실제 AI를 사용한 검증으로 보고하지 않는다.

범위: 이번 코드 이후 정규 로컬 자료를 새로 복원하는 경로를 해결했다. 과거 복원으로 이미 불명확한 ID가 된 음성 전용 자료는 자동으로 추정·재연결하지 않고 보존하며, 이 경로의 직접 피드백 요청은 계속 차단한다. 이미 피드백이 있는 복원 자료의 열람·재생은 그대로다. 개인자료 복원·실기 조회/업데이트·실제 유료 호출·결제·새 서버/Play 배포는 실행하지 않았다. 기존 내부v37에 포함되지 않은 개발본이다. 의존성/네이티브 변경이 없어 Expo 의존성 검사는 재실행하지 않았다.

근거: `.local-beta/restored-feedback-audit-20261018/`의 `before-results.json`(수정 전 재현), `verified-results.json`, `verified-tests.log`, `final-typecheck.log`, `summary.json`, `task-only.diff`. 수정 전 사본은 같은 폴더 `before/`에 보관했다.

## 시작 화면 최소화·저장 녹음 피드백 연결 — 2026-10-18

최신 사용자 요청을 반영했다. 로그인 전 첫 화면의 제품 영역은 VERORY / 기존 슬로건 “Build your speaking repertoire.” / 로그인 버튼만 남긴다. 무료 횟수 설명을 제거하고 기존 Google 아이콘 선택·연령 확인·인증 절차를 그대로 사용한다. 말하기·학습 탭 상단·처리 중 안내·녹음 제출·베타 안내 등의 사용자 화면에 있는 “AI 피드백”을 “피드백”으로 통일했다. AI 처리 안내·전송 동의·제공자·신고 기능과 모델/프롬프트는 유지한다.

3번 구현: 현재 앱에서 녹음만 로컬 저장한 로그인 계정의 답변에 “피드백 받기”를 연결했다. UI가 임의 URI나 질문을 제출하지 않고 현재 계정 소유의 답변 ID로 원본 녹음·질문을 다시 확인한다. 기존 영구 제출 기록(learning_<audioId>)과 ASR/생성 결과 checkpoint·서버 결과 조회를 사용한다. 새 답변 행을 추가하지 않고 같은 로컬 답변을 피드백이 있는 답변으로 원자적으로 보완하며 기존 생성일·최초 이야기·선택된 기준 대본·원본 파일·연습 횟수는 유지한다. DB 저장 실패 시 전체 보완이 롤백되고, 결과가 저장돼 있으면 재시작 후 추가 음성 전송/생성 없이 저장한다. 로컬 반영 직후 제출 완료 표시 전에 종료한 경우도 기존 결과를 읽어 마친다.

새 요청은 기존 동의/계정 검증/서버 한도를 통과해야 한다.0회에서 새 요청은 프로필의 구독 흐름으로 보내며, 같은 작업의 기존 결과 확인은 새 무료 횟수를 부여하지 않고 허용한다. 처리 중·검토 중인 다른 작업이나 미완료 피드백이 있으면 새 요청을 막는다. 숨은 화면·언마운트·계정 변경·연타를 차단하고 성공 시 정확한 같은 답변의 피드백 화면으로 이동한 뒤 상세 자료를 다시 읽는다. 요청 후 성공/응답 유실 모두 서버 잔여 횟수를 다시 조회한다. 상태 조회 실패가 이미 저장된 피드백을 취소하지 않으며, 저장된 결과만 로컬 반영하는 경로는 네트워크 없이 유지한다. Free 월3/유료 총33 정책은 변경하지 않았다.

실제 완료: DEV 전용 에뮬레이터에서360dp/글자100%,320dp/글자140%의 제목·슬로건·로그인 버튼과 학습 탭의 “피드백” 표시를 확인했다. 로그인 시작에는 학습 탭이 없다. 개발 도구의 파란 배너는 제품 화면 요소가 아니다. 마이크 권한false, 호스트 음성입력OFF를 유지했고 에뮬레이터 크기1680x2200/밀도320/글자1.0으로 복원했다.

코드·합성 검증: 전체190묶음2,133 PASS/2의도제외를 확인한 뒤 잔여횟수 갱신·진행 작업 차단을 최종 보완했다. 관련10묶음97 PASS와 TypeScript PASS로 재검증했다. 묶음별 마지막 결과를 합치면190묶음2,134 PASS/2의도제외/미해결실패0이며 실행 전후를 중복 합산하지 않았다. 실제 계정·개인 음성 전송/유료AI·구매·Flip5 조회/업데이트·서버 배포·새 Play 출시는 실행하지 않았다. 이번 개발본은 게시된 내부v37에 포함되지 않았다.

범위와 보류: 원래 로컬 답변/녹음 ID의 일치 검사를 유지한다. 백업 복원으로 ID가 바뀐 음성 전용 자료까지 일반화하려고 검사 완화를 검토했으나 자동 승인 검토가 소유권·잘못된 음성 방어 약화 위험으로 실행을 거절했다. 해당 완화 스크립트는 실행하지 않았고 원래 검사를 유지하는 경로로 구현했다. 백업에서 ID가 재작성된 음성 전용 자료에 대한 피드백 재요청은 이 완료 범위에 포함하지 않는다. 기존 피드백이 있는 복원 자료의 열람·재생은 변경하지 않았다. 실제 AI 제공/결제 제한은 유지하며 AI가 준비되지 않은 계정은 전송하지 않고 안내한다.

근거: `.local-beta/saved-feedback-20261018/`의 `summary.json`, `full-results.json`, `final-related-results.json`, `final-typecheck.log`, `dev-ui-verification.json`, `welcome-slogan-360.png`, `welcome-slogan-320-large.png`. 기존 변경 파일의 이번 작업 전 사본은 같은 폴더의 `before/`에 보관했다.

## 로그인 필수 진입·세 학습 탭 고정 상단 완료 — 2026-10-18

최신 사용자 결정에 따라 Guest 무료AI 제안은 폐기했다. 일반 계정 앱은 로그인 전 전면 시작 화면만 표시하며 학습 탭/계정 서비스를 마운트하지 않는다. 로그인 버튼→기존 Google 아이콘 팝업→기존 연령/인증·자료 연결 절차를 재사용한다. SDK 로그인이 복원되면 기존 계정 자료로 바로 들어가고, 로그아웃 시 시작 화면으로 돌아간다. 이전 로그인 전 자료를 삭제하거나 자동으로 다른 계정과 합치지 않는다. 첫 계정 연결·로그아웃·재로그인의 기존 DB/음성 해시 보존을 검증했다. 무료는 로그인한 Free 계정의 월3회, 유료는 총33회라는 기존 서버 원장을 유지하며 Guest권한/추가무료혜택을 만들지 않았다. DEV의 별도 로컬 capability는 UI 검증과 기존 자료 호환용이며 일반 사용자 Guest 진입이 아니다.

말하기·답변노트·단어장은 본문 스크롤 밖의 같은 계정/잔여횟수 상단을 공유하고 프로필/설정에는 중복 표시하지 않는다. 표시할 일반 화면과 인증된 계정이 준비됐을 때 기존 서버 상태를1회 조회한다. 조회 중 진행 표시, 실패 시—와 작은 재시도, 미동의 시 이용 안내로 이동하는 명시적 버튼을 제공한다. 실패 자동 재시도·숨은 화면 요청·오래된/언마운트된 헤더 콜백·Guest DEV 연결을 막고, 새 동의/로그인/구매/AI를 자동 실행하지 않는다. 프로필과 같은 상태를 사용하며0회와 미확인을 구분한다.

실제 완료: DEV 360dp 로그인 시작/Google 선택 팝업/닫기, 320dp·글자140% 시작 화면, 세 학습 탭/본문 스크롤/검색 키보드의 동일한 상단 좌표, 프로필 중복 없음 확인. 로그인 첫 화면의 상태바 대비도 보완했다. 기존 DEV 마이크 요청은 허용 없이 취소했고 마이크 권한false/PC입력OFF를 유지했다. 기존 에뮬레이터 크기1680x2200/밀도320/글자1.0으로 복원했다. 개인자료나 실제 계정 정보를 새로 가져오지 않았다.

코드·합성 검증: 전체188묶음 실행에서187통과/기존브랜딩소스경로검사1실패를 확인했다. 새 공통 헤더·시작 화면을 검증하도록 경로를 갱신한 뒤 관련10묶음112 PASS로 재검증했다. 묶음별 마지막 결과를 합친188묶음에서2,117 PASS/2의도제외/미해결실패0이며, 수정 전후 중복 사례를 합산하지 않았다. 최종 TypeScript PASS. 로컬 증분 타입 검사 캐시는 `.local-beta/typecheck.tsbuildinfo`에 보관한다. 의존성/네이티브/모델/프롬프트/서버/보안 키는 바꾸지 않았다.

3번의 ‘저장 녹음→AI 피드백’ 직접 액션은 이번에 구현하지 않았다. Guest를 없애도 로그인 사용자가 오프라인/연결 오류로 녹음만 저장할 수 있어 별도 연결 경로는 여전히 유용하다. 기존 AI/결제 제한과 실제 전송 동의 경계는 유지한다. 이번 변경은 개발본이며 기존 내부v37에는 포함되지 않았다. 새 Play 빌드/게시·Flip5 업데이트/화면조회·복원/초기화·실제AI/구매·서버배포는 실행하지 않았다. Flip5 일반 화면 준비 확인 대기는 계속 유지한다.

근거: `.local-beta/login-shared-header-20261018/summary.json`, `full-results.json`, `final-targeted-results.json`, `final-typecheck.log`, `dev-header-layout.json`, `dev-permission.json`, 같은 폴더의 DEV PNG/JSON. 이 기록은 이전 Guest 체험 제안과 화면 준비/검증 대기 기록보다 우선한다.

## v37 내부 출시 실제 완료·Flip5 화면 준비 대기 — 2026-10-18

사용자가 고정된 v37 AAB 업로드·기존 ‘개발자만’2명 대상 내부 출시를 명시 승인했다. 이전 자동 승인 검토 차단은 이 승인으로 해소됐다. 같은 SHA256 bd659dd28d281af53b80a9b747e57f1a2eed81f19a38808ef26966238cde136e 파일1개만 업로드했고 Console에서 실제 versionCode37/arm64-v8a/target36을 대조했다. release16을 저장·출시했고 활성/‘내부 테스터에게 제공됨’/게시2026-10-18 05:04/검토되지 않음을 실제 확인했다. 단순 제출 수락으로 완료 처리하지 않았다. 지원 기기 신규 제외0, 가독화 파일 미첨부 권고1건. 테스터/국가 설정·상품 판매·프로덕션·서버·권한을 변경하지 않았다. 참여 링크는 https://play.google.com/apps/internaltest/4700984984265510346 이다.

05:05:33 KST Flip5 설치 정보만 읽기 전용 재조회한 결과 여전히Play출처v36/최초설치2026-10-15 07:02:15다. 일반4탭 화면 준비 확인은 아직 없어 계층/인증 입력/화면을 조회하거나 촬영하지 않았다. v37 Flip5 업데이트·실기 UI 테스트·휴대폰 스크린샷은 대기다. 설치/삭제/초기화/복원은 실행하지 않았다. `play-v37-provided.png`는 Console 실제 제공 상태이며 Flip5 앱 스크린샷이 아니다. 근거: `.local-beta/flip5-ui-v37-20261018/release-actual.json`, `candidate-verification.json`, `review-and-status.json`, `play-v37-provided.png`.

## 출시 전 개선점 상세·추천 방향 — 2026-10-18

다음은 현재 코드 검토에 근거한 제안이며 v37에 추가 구현했다고 보고하지 않는다.

1. **Guest 무료AI3회(우선 정책·권한 정합성).** 현재 Guest는 기기 로컬 녹음/저장만 가능하고 AI 제출은 없다(`InitialStoryScreen.tsx:42,214,221`). 원래 의도를 기준으로는 로그인 전에도 실제 AI3회를 체험하게 하는 방향을 추천한다. 화면 숫자만3으로 바꾸지 않고 서버에서 임시 이용 권한과 차감을 관리해야 한다. 처음 새 계정으로 연결할 때 Guest2회 사용을 보존해1회만 남기는 식으로 중복 지급을 막고, 월무료총3/유료총33 정책을 유지한다. 기존 계정·다른 기기·기간 경계 연결은 같은 사람에게 이용권이 중복 지급되지 않도록 서버 원장 규칙을 먼저 정해야 한다. 녹음/재생/저장은 AI와 별도로 허용한다. 로그아웃/앱 재실행/재설치/요청 연타의 재지급·중복 차감 방지 검증도 포함한다. 이는 새 서버 권한 기능이며 이번 UI 내부 배포 승인으로 열지 않았다.

2. **말하기 잔여 횟수 조회·실패 복구(출시 전 개선 권장).** 현재 자동 상태 읽기는 프로필을 활성화할 때 시작하며(`ProfileMembershipSection.tsx:35`), 말하기는 받은 상태만 표시한다(`InitialStoryScreen.tsx:59,141`). 재실행 후 말하기를 먼저 열면—로 남을 수 있다. 말하기를 직접 열 때 기존 계정 상태를1회 읽고, AI 사용 완료/계정 변경/필요한 앱 복귀 시 공유 상태를 갱신하는 방향을 추천한다. 조회 중에는작은진행표시, 실패·오프라인에는—와작은재시도만 둔다. 로컬에서3이나0을 추정하거나 자동으로 새 동의/로그인창/구매/AI를 실행하지 않는다. 프로필과 말하기가 같은 서버 값을 공유하도록 유지한다.

3. **저장 녹음→AI 피드백(핵심 체험 연결 권장).** 대본 없는 기록은현재재생만 제공한다(`NoteDetailScreen.tsx:257`). ‘새 답변 추가’는 더보기 안에 있지만 같은 기존 녹음의 AI 요청 경로는 없다(`:169`). 녹음만 있는 상세에 핵심 액션 ‘AI 피드백 받기’1개를 두고, 로그인/혜택확인/필요한 명시적 전송동의를 거쳐 그 녹음을 사용하도록 제안한다. 재녹음은 필수로 만들지 않고 원본을 보존한다. 요청 연타/응답 유실/재시작에도 같은 요청을 안전하게 이어가고 중복 차감하지 않으며 실패 시녹음이 남아 있어야 한다. 새 결과는 질문노트 안에 누적하고 최초 이야기/기준 대본을 임의로 덮어쓰지 않는다. 현재 개인 녹음을 외부로 보내거나 AI를 실행하지 않았다.

4. **말하기 공통 상단(작은 UI 일관성 개선).** 헤더가 `InitialStoryScreen` 안에 있으므로 새 질문 소진/제출 복구 등 별도 화면에서는 함께 표시되지 않는다(`AppMain.tsx:248,273`). 말하기 탭 공통 영역에 계정/작은로그인/잔여횟수를두고 아래본문만 로딩·질문·소진·복구로 바꾸는 방향을 추천한다. 다른탭까지 정보를 반복하거나 설명문을 늘리지 않는다. 320dp/긴계정명/큰글자/키보드 변화는 DEV에서묶어 검증한 뒤 Flip5에서최종확인한다.

**추천 순서:** Guest권한 정책을 먼저 확정하고2·4를한묶음으로다듬는다. 이어1의서버원장과3의저장녹음피드백을함께연결한다. 각변경은DEV에서빠르게검증하고다음내부후보로묶어배포한다. 이번고정v37은그대로실기기준점으로사용한다. 일반출시전에는실제AI차감/오류복구와실제구독구매·갱신·취소·만료검증이남아있다. v37은기존AI·결제차단검증모드를유지하므로실제운영검증완료로취급하지않는다.

## Flip5 UI 적용용 v37 후보·출시 전 점검 — 2026-10-18

실제 완료: Flip5 SM-F731N의 com.justspeak.app은 Play 출처v36/최초 설치2026-10-15 07:02:15로 확인했다. 설치 서명CF3129…와 로컬 업로드 서명E7E31A…가 달라 직접 덮어쓰기를 하지 않았다. Console 최고 업로드/내부 제공 버전36, 기존 선택된 ‘개발자만’2명과 참여 링크를 읽기 전용 확인했다. 같은 외부 Firebase 설정·기존 업로드 키·엄격한 검증 모드로 v37을 로컬 빌드했다. 후보 SHA256 bd659dd28d281af53b80a9b747e57f1a2eed81f19a38808ef26966238cde136e, 26,002,158 bytes. 고정 소스377개/실제 포함 클라이언트175개 일치, 새 Android 권한0, debuggable/allowBackup=false, 개인DB/백업/키·서버 소스 포함0이다.

코드·합성 검증: 직전 헤더5묶음56 PASS/TypeScript PASS 후 소스 변경 없이 후보를 생성했다. 추가 출시 안전7묶음86 PASS(서명 래퍼·설치 검증·Guest 실제 파일 보존·프로필·할당량·녹음 진입·피드백 경계). 앞선 전체187묶음 분리 통과와 이번 관련 검증은 실행 범위를 구분한다.

사용자 입력/승인 대기: 자동 승인 검토가 Play ‘새 버전 만들기’를 실행 전에 거절했다. 사유는 Flip5 적용/테스트 요청이 새v37 Play 업로드의 명시 승인까지 포함하지 않는다는 것이다. v37 AAB와 기존 내부 테스터2명에 한정해 업로드·내부 출시 승인을 별도로 요청했다. 초안/업로드/출시0건이며 우회하지 않는다. Flip5 일반4탭 화면 준비 확인도 아직 없어 화면/계층/인증 입력을 조회하거나 촬영하지 않았다. 실제 설치는v36이며 v37 적용·UI 기능 검증·스크린샷은 미완료다. 삭제/초기화/복원/권한 변경/실결제/AI/서버 배포는 실행하지 않았다.

출시 전 코드 검토: (P1) Guest는 현재 로컬 녹음만 가능하므로 원래 기대한 Guest 무료AI3회와 제품 정책/서버 권한/UI를 일치시켜야 한다. (P1) 프로필을 열기 전 말하기 잔여 횟수는—로 남을 수 있어 상태 조회/재확인 동선이 필요하다. (P2) 녹음만 저장한 답변에 로그인 후 같은 녹음의 명시적 AI 요청 동선이 없다. (P2) 질문 소진/제출 복구에서도 계정/잔여 헤더를 유지할 필요가 있다. 후보는 계속 AI/결제 제한 검증판이며 실제 AI·구매/갱신/만료 검증은 일반 출시 전 별도 단계다.

근거: `.local-beta/flip5-ui-v37-20261018/{installed-before,candidate-verification,review-and-status}.json`, `release-safety-tests.log`, `.local-beta/speaking-header-20261018/{targeted-tests,typecheck}.log`. 후보는 같은 폴더의 `VERORY_v37_ui_guest_header.aab`.

> 후속: [1단계 계정·오류 복구의 로컬 구현·검증 및 남은 항목](VERORY_UX_STAGE1_RECOVERY_2026-10-17.md). [2단계 제출 작업 재개의 구현·검증](VERORY_DURABLE_SUBMISSION_RECOVERY_2026-10-17.md). [3단계 검색·탐색·상태 안내의 구현·검증](VERORY_UX_STAGE3_SEARCH_STATUS_2026-10-17.md). [4단계 학습 흐름의 구현·검증](VERORY_UX_STAGE4_LEARNING_FLOW_2026-10-17.md). [전체 재검증·무료 이용/로그인 보완](VERORY_FULL_REVALIDATION_2026-10-17.md). 아래는 수정 전 감사 시점의 관찰을 보존한 기록이다.

## 판단

4탭, 최근 기본 답변노트, 주제 폴더, 짧은 로그인 버튼과 좌우 프로필 카드의 기본 구성은 유지할 만하다. 지금 우선순위는 계정 전환·오류 복구·작업 재개와 학습 과정의 연결이다. 새 탭이나 복잡한 통계를 늘리기보다 기존 화면의 다음 행동을 분명히 만드는 편이 제품 성격에 맞는다.

아래는 현재 로컬 구현을 대상으로 한 검토다. 사용자 Flip5 설치판의 모든 상태가 동일하다고 보증하지 않으며, 실제 로그인·결제·AI 성공/실패나 개인 자료 손실 사고를 재현한 보고서도 아니다.

## 검토 범위와 실행

- 실제 최신 소스: `C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak`, branch `codex/isolated-learning-transfer`, HEAD `02c96d3836386c505b39a70a6dff67ded3241bd3` + 기존 로컬 변경. ChatGPT 경로의 오래된 앱 소스는 사용하지 않았다.
- 정상 화면은 기존 `com.justspeak.app.dev` / `emulator-5556`에서 관찰했다. 기존 명시적 DEV 예시2노트·3답변·합성 오디오만 사용했고 새 예시는 추가하지 않았다.
- 화면: 프로필·구독 안내, 최근 목록·주제 폴더, 답변 상세·연습 준비, 단어장·펼친 표현·출처, 설정. 360dp/기본 글자, 320dp/150%·180%, 기존 넓은 표시를 확인했다.
- 주제 폴더 Back 문제는 실제 Android 가장자리 제스처로 재현했다. 에뮬레이터 툴바 Back/ESC 전달 결과는 재현 근거로 사용하지 않았다.
- Computer Use 최초 조회는 접근 승인 시간 초과였고, 사용자 접근 허용 후 정상 화면 검토를 진행했다. 인증 입력/계정 선택/암호 화면은 조작하거나 촬영하지 않았다.
- Flip5/Fold, 원본 백업·복원, 실제 마이크 녹음·구매·유료 AI·배포·판매·권한·자격증명 변경은0건. 앱 소스·기존 테스트는 수정하지 않았다. 감사 문서와 별도 합성 재현 파일만 추가했다.
- 기존 관련 회귀 검사 **15 suites / 171 PASS / 0 FAIL**. 별도 감사 probe **3 suites / 10개 문제 동작 관찰**. 후자는 잘못된 현재 동작이 재현됐다는 뜻이며 제품 정상 PASS가 아니다. 전체 테스트1805개를 이번 검토에서 다시 실행한 것으로 보고하지 않는다.
- 점검한 DEV 표시 설정은 원래 `1680x2200px / density320 / fontScale1.0`으로 복원해 읽기 전용 확인했다. DEV 배너와 예시 문구는 출시 UI의 문제로 집계하지 않았다.

## 먼저 해결할 문제

P1은 기존 자료 접근·복구가 막히거나 실 AI 활성화 전에 반드시 대비할 항목, P2는 잘못된 결과·안내·이동을 일으키는 항목이다. 코드 확인/합성 UI 재현/실제 DEV 화면 재현을 구분한다.

### UX01 · P1 · 피드백 조회 오류가 전체 앱을 막음

- 확인 수준: **합성 UI 재현2조건 + 전역 차단 코드**.
- 조건·영향: 새 답변 저장 후 필수 피드백 조회가 실패하거나 record=null이면 오류 문구만 보이고 재시도·닫기가 없다. Back 요청도 동작하지 않으며 pending 상태는 다른 탭 진입을 차단한다. 같은 자료의 조회 실패가 지속되면 재시작해도 같은 막힘으로 돌아간다.
- 권장 방향: 오류 재조회와 안전한 임시 이탈을 제공한다. 피드백 미완료 위치와 기존 자료는 보존하고 자동 완료 처리하지 않는다.
- 근거: [SpeakingFeedbackRevealModal.tsx:81](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/story/SpeakingFeedbackRevealModal.tsx:81), [SpeakingFeedbackRevealModal.tsx:193](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/story/SpeakingFeedbackRevealModal.tsx:193), [SpeakingFeedbackRevealModal.tsx:262](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/story/SpeakingFeedbackRevealModal.tsx:262), [AppMain.tsx:128](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/AppMain.tsx:128).

### UX02 · P1 · 오프라인 장애가 강제 로그아웃으로 이어짐

- 확인 수준: **네이티브·콜드 시작 코드 확인; 실제 인증/폰 재현 미실행**.
- 조건·영향: 로그인 계정의 current() 및 auth listener가 getIdToken(true) 실패를 모두 signOut으로 처리한다. 일시적인 네트워크 오류도 계정 로컬 자료를 열지 못하는 상태를 만든다. 원본 삭제 증거는 없으며 빈 guest 목록/인증 오류로 자료가 사라진 듯 보이는 문제다.
- 권장 방향: 네트워크 장애와 실제 인증 철회/거절을 구분한다. 검증된 로컬 소유 자료의 오프라인 접근 정책을 서버 AI/구독의 fresh 인증과 분리해 설계한다. 단순 인증 우회로 고치지 않는다.
- 근거: [AccountAuthModule.kt:65](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/android/app/src/main/java/com/justspeak/app/AccountAuthModule.kt:65), [AccountAuthModule.kt:170](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/android/app/src/main/java/com/justspeak/app/AccountAuthModule.kt:170), [vaultAccountController.ts:93](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/accounts/vaultAccountController.ts:93).

### UX03 · P1 · 첫 로그인 뒤 guest 자료가 사라진 듯 보임

- 확인 수준: **기존 SQLite 합성 테스트 + 실제 UI 분기 확인**.
- 조건·영향: guest 자료가 있는 설치에서 프로필 첫 로그인은 별도 빈 계정 공간을 만든다. 원본은 남지만 사전 안내·자료 위치 안내가 없고, 기존 계정 공간이 생긴 뒤에는 백업의 guest 연결 선택도 숨겨진다. 현재 Flip5 자료가 사라졌다는 주장은 아니다.
- 권장 방향: 로그인 전 guest 건수와 보존 위치를 보여 주고 별도 보관/명시적 연결을 선택하게 한다. 이미 만들어진 빈 계정에도 안전한 연결 경로를 둔다. 자동 합치기나 삭제는 하지 않는다.
- 근거: [vaultAccountController.ts:85](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/accounts/vaultAccountController.ts:85), [ProfileAccountSection.tsx:37](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/profile/ProfileAccountSection.tsx:37), [TransferWorkspace.tsx:67](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/settings/TransferWorkspace.tsx:67), [accountIntegration.test.ts:189](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/tests/accounts/accountIntegration.test.ts:189).

### UX04 · P1 · 인증 대기·오류에서 다른 계정으로 복구할 수 없음

- 확인 수준: **실제 경계/프로필 컴포넌트 합성 재현2상태**.
- 조건·영향: SDK 계정은 있으나 verification/error인 상태에서 4탭 대신 요약 프로필만 나온다. 요약 프로필은 로그인 버튼을 숨기고 로그아웃은 settings 모드에만 있다. 설정 진입도 없어 인증 재확인만 반복한다.
- 권장 방향: 해당 예외 화면에도 로그아웃·계정 재선택을 명시적으로 제공한다. 자료를 보존하고 이전 계정 UI/늦은 콜백의 차단은 유지한다.
- 근거: [AccountAppBoundary.tsx:54](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/accounts/AccountAppBoundary.tsx:54), [ProfileAccountSection.tsx:31](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/profile/ProfileAccountSection.tsx:31), [ProfileAccountSection.tsx:47](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/profile/ProfileAccountSection.tsx:47).

### UX05 · 실 AI 활성화 전 P1 · 제출 중 강제 종료 뒤 같은 작업을 이어갈 경로 없음

- 확인 수준: **코드상 영속성/재시작 경로 확인; 실제 과금 사고 미실행**.
- 조건·영향: 녹음 asset/id와 scoped draft handle이 메모리에 있고 답변 DB 저장은 ASR·대본 생성 후다. 서버 성공/횟수 차감 후 로컬 저장 전 프로세스 종료 시 같은 job의 결과를 다시 찾는 화면·영속 메타데이터 경로가 없다. 파일 바이트 보존과 작업 재개 성공은 다르다.
- 권장 방향: 계정별 제출 중/저장 대기 기록을 먼저 영속화하고 재시작 후 같은 job 재조회·저장 재시도를 제공한다. 새 유료 요청을 자동 생성하지 않는다.
- 근거: [recordingDraft.ts:25](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/services/recordingDraft.ts:25), [scopedLearningRepository.ts:147](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/data/scopedLearningRepository.ts:147), [learningPipelineService.ts:197](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/services/learningPipelineService.ts:197), [learningPipelineService.ts:306](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/services/learningPipelineService.ts:306).

### UX06 · P2 · 과거 답변을 검색해도 최신 답변이 열림

- 확인 수준: **실제 검색/목록 콜백 합성 재현**.
- 조건·영향: 과거 답변만 검색에 일치해도 유형 카드가 반환되고 클릭은 항상 최신 answers[0]을 고른다. 재현에서는 old만 일치했지만 new가 선택됐다.
- 권장 방향: 일치한 답변을 최초 선택하고 같은 유형 내 다른 답변 이동은 유지한다. 필요하면 검색 결과에 일치 내용 한 조각만 표시한다.
- 근거: [NotesListScreen.tsx:51](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/notes/NotesListScreen.tsx:51), [answerFamilyGroups.ts:41](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/data/answerFamilyGroups.ts:41), [answerFamilyGroups.ts:49](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/data/answerFamilyGroups.ts:49).

### UX07 · P2 · 주제 폴더의 Android 뒤로가기가 말하기로 이동

- 확인 수준: **DEV 실제 화면·가장자리 제스처 재현 + 코드**.
- 조건·영향: 답변노트→주제별→집 폴더 안에서 Android 뒤로가기를 하면 전체 주제 목록을 건너뛰고 말하기 탭으로 갔다. 화면의 전체 주제로 돌아가기 버튼과 결과가 다르다.
- 권장 방향: 폴더→전체 주제→상위 탭 순으로 내부 탐색 상태를 먼저 되돌린다.
- 근거: [AppMain.tsx:133](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/AppMain.tsx:133), [NotesListScreen.tsx:23](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/notes/NotesListScreen.tsx:23), [NotesListScreen.tsx:154](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/notes/NotesListScreen.tsx:154).

### UX08 · P2 · 답변 상세의 긴 표현·뜻을 펼쳐도 전문이 잘림

- 확인 수준: **실제 CompactExpressionsList props 합성 재현; 픽셀 측정은 미실행**.
- 조건·영향: 펼친 상태에도 영어와 뜻은 각각 numberOfLines=1이고 전문을 보여 주는 다른 Text는 없다. 확장 영역은 예문·출처만 추가한다. 접근성 라벨에 전문이 있어도 일반 화면 읽기의 문제는 남는다.
- 권장 방향: 접힌 상태의 밀도는 유지하고 펼친 상태에서 영어·뜻을 여러 줄로 보여 준다.
- 근거: [FeedbackContent.tsx:438](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/notes/FeedbackContent.tsx:438), [FeedbackContent.tsx:445](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/notes/FeedbackContent.tsx:445).

### UX09 · P2 · 단어장 주제 필터와 검색 범위가 다름

- 확인 수준: **실제 ExpressionsScreen/VocabularyRow 합성 재현**.
- 조건·영향: 같은 표현이 집·여행 양쪽에 있고 여행 예문에만 검색어가 있으면 집 필터에서도 결과가 나온다. 펼친 화면은 집 출처만 표시해 검색어를 찾을 수 없다.
- 권장 방향: 선택한 주제의 출처로 범위를 먼저 좁힌 뒤 검색하거나 일치한 출처를 명시적으로 보여 준다.
- 근거: [ExpressionsScreen.tsx:13](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/expressions/ExpressionsScreen.tsx:13), [ExpressionsScreen.tsx:58](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/expressions/ExpressionsScreen.tsx:58).

### UX10 · P2 · 새 결제 대기·보류 상태에 과거 만료 구독 안내가 표시됨

- 확인 수준: **실제 구독 컴포넌트 합성 재현3상태; 실제 구매 미실행**.
- 조건·영향: [과거 expired, 새 pending/hold/paused]에서 current는 배열 첫 항목, restricted는 전체 배열을 보아 만료 안내와 예전 만료일을 보여 준다. 서버 배열은 purchase_ref 순이다. 결제 차단 자체는 유지되며 실제 권한 오지급을 뜻하지 않는다.
- 권장 방향: 이용 가능→결제 대기/문제→최근 만료의 상태 우선순위를 정하고 해당 항목의 날짜를 표시한다.
- 근거: [ProfileMembershipSection.tsx:18](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/profile/ProfileMembershipSection.tsx:18), [ProfileMembershipSection.tsx:45](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/profile/ProfileMembershipSection.tsx:45), [subscriptionStore.ts:154](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/server/billing/subscriptionStore.ts:154).

### UX11 · P2 · 백업 용량·저장 공간 실패가 암호/계정 확인으로 안내됨

- 확인 수준: **네이티브 오류 변환 및 UI 문구 코드 확인**.
- 조건·영향: 저장 공간 부족·백업 한도·파일 오류 등을 export catch가 TRANSFER_INVALID로 합치고 UI는 계정·암호·파일 확인을 안내한다. 파일 선택기 전 저장 실패에서 사용자가 할 조치를 알 수 없다. 실제 용량을 손상/변경해 시험하지 않았다.
- 권장 방향: 저장 공간 부족·한도 초과·선택 취소·형식·인증을 안전한 고정 문구로 구분하고 현재 대상 건수·크기와 필요한 여유 공간을 먼저 보여 준다.
- 근거: [LearningTransferModule.kt:100](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/android/app/src/main/java/com/justspeak/app/LearningTransferModule.kt:100), [LearningTransferModule.kt:245](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/android/app/src/main/java/com/justspeak/app/LearningTransferModule.kt:245), [LearningTransferSection.tsx:23](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/settings/LearningTransferSection.tsx:23).

### UX12 · P2 · 구매·구매 복원 진행이 구독 준비 중으로 바뀜

- 확인 수준: **상태 계산/실제 표시 분기 코드 확인**.
- 조건·영향: 작업 중 billingReady=false가 되어 구매/복원 맥락이 사라지고 구독 준비 중으로 표시된다. 진행 중인지 연결 실패인지 사용자가 구분하기 어렵다.
- 권장 방향: 결제 확인 중/구매 복원 중/상태 확인 중을 구분하며 중복 실행 차단은 유지한다.
- 근거: [accountExperience.ts:35](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/accounts/accountExperience.ts:35), [ProfileMembershipSection.tsx:43](C:/Users/Guiny/Documents/Codex/2026-10-11/task-2/just-speak/src/features/profile/ProfileMembershipSection.tsx:43).

## 시각·접근성 보완

- 기본 360dp의 프로필·최근 카드·폴더는 간결하고 읽기 쉽다. 적은 자료에서 화면 아래 빈 공간이 있는 것은 정상이며 불필요한 카드로 채울 필요가 없다.
- **터치 영역:** 검색34dp, 답변 이동36dp, 피드백 이동32dp가 있다. 화면상 아이콘 크기를 유지하면서 padding/hitSlop으로 터치 영역을 확장하는 쪽이 적합하다. [Google Android 접근성 안내](https://support.google.com/accessibility/android/answer/7101858?hl=en)는 일반적으로48×48dp를 권장한다. 확대된 터치 영역이 이웃 버튼과 겹치지 않도록 확인해야 한다.
- **대본 컨트롤:** 실제 360dp/기본 글자에서 대본 듣기·내 녹음 듣기·연습하기를 한 줄에 둔 연습 버튼이 카드 안쪽 우측 여백을 침범해 보인다. 버튼은 화면 안에 있고 조작 불가가 아니므로 경미한 배치 문제로 분류한다. 현재 세로 전환은 width<360 또는 fontScale>=1.3 기준이다. 컨트롤이 사용할 수 있는 실제 너비로 줄바꿈/세로 전환을 판단하는 편이 안정적이다.
- **큰 글자:** 320dp/150%에서 긴 ‘연습 적은순’도 모두 들어갔다. 180%에서는 제목·정렬 사이 간격과 우측 검색 여백이 매우 좁아지고 ‘답변노트’ 탭 이름이 어색하게 두 줄로 갈라졌다. 버튼 소실이나 조작 불가를 확인한 것은 아니다. 글자 확대를 막지 말고 헤더 줄바꿈·탭 라벨의 의도적인 두 줄 배치를 보완한다.
- 답변 상세의 긴 영어 질문·대본은 본문 스크롤로 볼 수 있었다. 녹음 준비 상태와 읽기/말하기 구분 문구는 있으나, 모드가 대본 표시 여부로 결정된다는 설명은 초보 사용자에게 부족하다.

## 이 앱에 우선 필요한 기능

1. **내 원문 보기/대본 비교.** 현재 일반 상세에는 추천 대본·부분 피드백·원음은 있지만 제출한 전사 원문 전체를 다시 여는 경로가 없다. ‘내 원문 보기’를 접어 두고 필요할 때 원문/추천 대본을 비교하게 한다. 두 자료를 덮어쓰거나 합치지 않는다.
2. **읽기 10회 → 다시 말하기 → 이어 연습.** 누적 횟수와 별도로 현재 세션의 `3/10` 정도만 작게 보여 주고, 10회 완료 뒤 ‘대본 없이 말하기’를 제안한다. 현재 ‘연습하기’ 기본 진입은 대본 숨김·말하기 준비라 학습 순서가 모호하다. 강제로10회를 마치게 막기보다 모드를 명확히 선택하고 마지막 연습을 이어갈 수 있게 한다. 새 통계 탭은 필요하지 않다.
3. **같은 질문에 새 답변 추가.** 현재 자동 질문 풀은 이미 답변한 유형 전체를 제외한다. 노트 상세의 더보기 안에 ‘새 답변 추가’를 두면 새 경험·다른 변형 답변을 같은 질문노트에 쌓을 수 있다. 기존 대본과 연습 기록은 그대로 보존하고 사용자가 명시적으로 선택한 대본만 바꾼다.
4. **백업 상태와 간단한 단계 안내.** 마지막 파일 저장과 재열기 일치 확인을 별도 표시하고 그 뒤 자료 변경 시 새 백업 필요를 알려 준다. 일반 사용자 화면은 ‘대상 확인→파일 저장→재열기 검증’으로 묶고 SDK/metadata 용어는 상세 설명으로 옮긴다. 암호·원문 기록을 상태 표시에 저장하지 않는다.
5. **계정·서비스 상태 분리.** 로그인 완료/로컬 자료 위치/서버 연결 필요/구독 확인 중을 구분한다. 계정 서비스 미설정 상태에서 이미 로그인했어도 ‘로그인 후…’라고 반복하는 문구는 바꾼다. 현재 백업/계정 분리는 유지하면서 사용자에게 자료가 어디 있는지 알려 주는 것이 중요하다.

신규 계정 생성을 일반 사용자에게 공개할 때는 **계정·자료 삭제 요청 경로**도 함께 준비해야 한다. 현재 확인한 설정/프로필에는 해당 진입이 없다. 기존 외부 요청 웹 경로 존재 여부는 이번에 확인하지 않았다. 앱 안에서 계정 생성을 제공하는 경우 앱 내 요청 경로와 웹 요청 경로가 필요하다는 [Google Play 공식 안내](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)를 확인했다. 계정 삭제·로컬 자료 삭제·구독 해지를 구분하고 백업과 명시적 선택을 설계해야 하며, 이번 검토에서 삭제를 실행한 것은 아니다. 닉네임 편집·도움말/문의는 그 다음의 작은 개선으로 두어도 된다.

## 정상 또는 이미 구현된 부분

- 최근 기본 목록, 주제 폴더, 제목 왼쪽 주제 라벨, 간결한 답변/연습 숫자.
- 프로필의 짧은 로그인 버튼, 우상단 설정 진입, 좌우 요금제/이용 횟수 카드. 잔액 미확인 때 임의로3회를 표시하지 않음.
- 단어장 검색·주제 필터·펼친 전문·여러 출처·정확한 출처 답변 이동. 이를 신규 미구현 기능으로 제안하지 않는다.
- 기존 검사에서 녹음 이탈 확인·일시정지·연타 중복 저장 차단·저장 실패 녹음 유지·저장 성공 후 화면 조회만 재시도·원본 보존은 통과했다. 이번에 실제 새 녹음/저장/재시작 유지 실험을 반복한 것은 아니다.
- 미사용 HomeScreen/TenReadScreen/RecallSpeakingScreen의 잠재 문제를 현재 실행 화면의 버그로 집계하지 않았다.
- 서버 미연결, 구독 임시/판매 미활성, 실제 AI/결제 미검증은 알려진 운영 준비 상태다. 이를 새 UX 버그나 사용자 과금 사고로 섞지 않았다. 새 클라우드 리소스·키·권한·비용 승인은 여전히 별도이며 이번 검토 요청으로 승인된 것으로 취급하지 않는다.

## 수정 묶음 제안

1. 계정 오프라인/전환 안내·인증 오류 복구·피드백 오류 복구를 먼저 묶는다. 보안·소유권 규칙을 유지하며 예외 상태에서 다음 행동을 제공한다.
2. 실 AI 활성화 전에 제출/저장 대기 작업의 영속화와 동일 결과 재조회를 완성한다.
3. 검색·폴더 Back·긴 표현·구독/백업 상태 문구를 한 묶음으로 고친다. 정상 화면과 오류/오프라인/큰 글자 조건을 함께 검사한다.
4. 원문 비교·읽기 진척·같은 질문 새 답변·백업 상태를 기존 화면 안에 작게 추가한다. DEV에서 먼저 확인한 뒤 내부 테스트는 검증된 묶음으로 올린다.

## 재현 자료와 검증 한계

- `notes-probe/probe-observations.json`: 실제 exported UI 함수의 검색 선택·긴 표현·주제 검색 관찰3건.
- `practice-probe/feedback-error-observations.json`: 실제 모달의 조회 거절/자료 없음 두 조건. 합성 hook과 onRequestClose seam을 사용했고 Android 실제 오류 화면을 강제 생성하지 않았다.
- `accounts-probe/audit-result.json`: 실제 계정 경계/요약 UI2상태와 구독 상태3조합. 초기 native bootstrap effect는 실행하지 않았다.
- 실제 UI는 지원 Computer Use로 관찰했다. 개인 실기기·네트워크 인증 장애·기기 저장 공간 부족·서버 성공 후 강제 종료·실제 결제 상태는 조작하지 않았으므로 해당 항목의 근거는 코드/합성으로 한정한다.
- 앱 source 수정0, 기존 tests 수정0, 배포0. 이 보고서는 수정 완료 보고서가 아니다.
