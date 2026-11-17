# RELEASE-004 — 관리자 AI 재개 결과 안내 / REVIEW

**UI 후보 수정·검증 완료, 실제 AI 재개 미확인.** 사용자가 재개를 눌러도 무반응처럼 보인다고 보고했다. 확정한 UI 문제는 긴 운영 화면 하단에서 조작한 결과가 맨 위에만 나타나 스크롤 위치에서 보이지 않는 것이다. 이 문제와 실제 서버 요청 거절 원인을 구분한다. 현재 설치된 v89가 수정됐다고 주장하지 않는다.

## 구현과 검증

- 후보 브랜치: `codex/managed-budget-live-20261117`.
- 구현 SHA: `e621bdbde81a8cfa5d8748e4622a81cb3ee5d369`.
- `src/features/settings/AdminMonitorSection.tsx`: 기존 PageScroll ref를 연결하고 명시적 변경 요청의 유효한 성공/실패 결과가 도착하면 상단 상태·오류·재인증 안내로 이동한다. 서버가 held를 반환하면 그대로 대기로 표시한다.
- `tests/accounts/adminMonitorUi.test.ts`: 403/409/503, 실제 running/held 응답, 닫힌 화면·계정 변경 뒤 늦은 결과를 추가 검증했다. 폴링·전경 복귀·확인 취소에는 자동 스크롤/추가 요청이 없다.
- 수정 전 재현: UI 41개 중 36 통과·5 실패. 새 5개 실패 모두 기대한 결과 안내 이동이 0회였다. 기존 34개는 통과했다.
- 수정 후 UI **41/41**, client **11/11**, 합계 **52/52 통과**. `node node_modules/typescript/bin/tsc --noEmit` exit0. `git diff --check` 통과.
- Jest는 기존 설정의 Windows 경로 매칭 때문에 처음 `No tests found`였다. 설정 파일 변경 없이 `--runTestsByPath <파일> --testMatch '**/tests/**/*.test.ts' --runInBand --silent`로 해당 테스트만 실행했다. 실제 기기 렌더링 검증은 수행하지 않았다.
- 정본 `npm run workspace:check` 통과: 협업 HEAD `4be4f8cf98071ed9f4533ed2df9234326a0375aa`, 정본 소스 1.1.9(88). 후보 worktree 실행은 정본 경로 안내로 exit1이었다. 설치된 내부 v89와 정본 v88을 혼동하지 않는다.

## 실제 관측

대상은 승인된 Account 서비스 `srv-db9j7ndg1s2s738ts8mg`, 배포 `e070fde59ba363937a70cf569260d6bdb8c0f016`, 인스턴스 rdjvz다. Render 최신 배포 조회에서 기존 [배포](https://dashboard.render.com/web/srv-db9j7ndg1s2s738ts8mg/deploys/dep-dbtukvpsrm7s73e3frrg)가 Live였다.

| 시각 UTC | 관측 |
|---|---|
| 2026-11-17 12:57:51.858 | 예산 revision2, held1, reconciliation_required, project_limit/project_at/server_at 모두 null, sync idle |
| 12:57:52.541 | OpenAI project spend limit GET200, USD20, enforcement inactive |
| 12:57:52.811 | OpenAI organization spend limit GET200, USD15, enforcement inactive |
| 13:05:38.183 | 같은 generation/revision/상태, 적용 영수증 없음, reconciliation_required 알림 pending1, managed attempts0 |

`inactive`만으로 강제 한도 미설정이라고 판단하지 않는다. 공급자 상태는 기존 의미대로 별도 해석하며 이번에는 새 차단 시험을 하지 않았다. 현재 자동 계산 한도가 적용됐다는 증거가 없다. managed attempts0은 기존 운영 전체의 과거 AI 호출이 0이었다는 뜻이 아니다.

관측기는 배포/service를 먼저 고정 검증하고 `better-sqlite3` readonly·fileMustExist·query_only 연결과 짧은 deferred SELECT만 사용했다. budget constructor는 HOLD/스키마 쓰기를 하므로 호출하지 않았다. journal mode는 delete다. 정책 숫자·제어 상태·알림 집계만 읽고 사용자 행·계정 식별자·키 본문은 출력하지 않았다.

- 로컬 C등급 증거: `artifacts/managed-budget-resume-20261117/observation-1.json`, SHA256 `f3af175356c1af3b7d3fc7b29c1d84ea13cf5f33a27e7cbb2afb37aa0333c650`.
- 후속 증거: 같은 폴더 `observation-2.json`, SHA256 `d04b20ec08c7575bad119d237a4b8b3d48d7d51390c54c7f74a73946ce6311cc`.
- 두 인접 사용자 응답의 관측 합계: DB readonly2, OpenAI GET2, 공급자 변경·AI 호출0. 이번 화면 문제 응답에서는 추가 DB readonly1, 공급자 GET/POST0.
- 제한된 Render 로그 조회에는 일치 항목이 없었다. 로그 부재로 앱 POST가 없었다고 단정하지 않는다. 로컬 비승격 네트워크는 DNS 실패였으며 성공한 readiness 결과로 기록하지 않는다.

## 남은 원인과 다음 단계

현재 증거는 재개 처리 진입 전의 확인·재인증·세션·revision 경계에서 멈췄을 가능성과 양립하지만, 정확한 거절 코드는 아직 UNKNOWN이다. 사용자 사진은 확인창이 열렸다는 사실만 보여 준다. 클릭하지 않았다고 단정하거나 OpenAI 실패라고 추측하지 않는다.

현재 앱에서 확인창을 닫은 뒤 운영 현황 맨 위의 문구를 확인한다. `다시 로그인한 뒤 변경해 주세요`라면 기존 정상 로그인 확인 후 운영 현황을 다시 열고 AI 재개를 명시적으로 진행해야 한다. 로그인 성공이 이전 재개 명령을 자동 실행하지 않는 경계는 유지한다. 다른 오류라면 그 응답을 기준으로 해결한다. 인증을 우회하거나 서버 DB의 held를 직접 바꾸지 않는다.

최우선 P0는 **소유자 재개 요청의 실제 처리 결과와 첫 한도 적용 영수증 확보**다. 성공 뒤에만 주기 동기화·내부 테스트 구매/사용 연동·메일 도달을 검증한다. 실제 동작 증거 없이 공개 GO를 선언하지 않는다.

## 보존·출시 관문

- L1 기존 내부 v89·운영 서버 배포 불변. 새 APK/AAB 생성·설치·Play 변경0. 이번 UI 수정은 아직 설치본에 포함되지 않았다.
- L2 결과 안내 후보 결함 개선, 기기 반영·실사용 검증 미완료. L3 내부 구매/이용권 검증 대기 유지.
- L4 실제 상태 HOLD 확인, 자동 한도 활성화 미완료. L5 기존 백업·복원 증거 및 독립 장치 키 보관 DEFERRED 유지. L6 사용자 Play 자격 해결 유지.
- 운영 설정·DB DML·배포·유료 AI·실결제·메시지 발송·기기 조작·파일 삭제0. 원본 앱·키·사용자 자료·기존 실패 증거 보존.
- 변경 영역 metadata: 로컬 관측 폴더 파일3/6,230bytes, 직전 동일 범위 기준 없음. 모두 조사/검증 증거 C등급으로 보존하며 정리0. 대규모 스캔 없음.
- TASK026/028·Track B HOLD, 다음 TASK 자동 발행0. 최종 상태 REVIEW, ChatGPT 검토 대기.
