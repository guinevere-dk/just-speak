# PUBLIC-COST-CLOSURE-08 후속 단순화 — REVIEW

2026-11-08 KST. **PARTIAL / PUBLIC_COST_CLOSURE=false / PRODUCTION_NO_GO**.

**권장안은 전용 OpenAI 프로젝트 hard spend limit + 단일 AI 계정 서버 + 영속 서버 예산 + 재기동/복구 HOLD·수동 재개다.** 별도 witness 서비스 구현을 먼저 요구하는 출시 순서를 줄인다. 다만 운영 프로젝트 한도·키 배치·재개 통제가 아직 입증되지 않아 기존 witness/guard를 제거하지 않았다. 운영 안전성이나 출시 PASS 판정이 아니다.

## 기준·후보

- 사용자 채팅의 ‘08 PARTIAL 검토 및 최소 구조’ 1–7항으로 진행. 임의 새 TASK 발행 없음.
- 협업 기준 `92348306c794447b4f91dcf1022217ad2e53290e`; 시작/제출 전 fetch, local/remote0/0, 기존 변경 없음.
- 08 부모 `4bd798f48c12eb11618cd30eef4a89793f208796` 보존. 기존 worktree에서 새 **`codex/public-cost-minimal-08`** 사용.
- 구현 **`e040fe2240a8167e478e4b2b7ac23bcada154d6b`**, 일반 push/remote 일치 확인. [후보 커밋](https://github.com/guinevere-dk/just-speak/commit/e040fe2240a8167e478e4b2b7ac23bcada154d6b).
- [최소 아키텍처·비교·FFmpeg 명령 초안·P0 종료 기준](https://github.com/guinevere-dk/just-speak/blob/e040fe2240a8167e478e4b2b7ac23bcada154d6b/docs/PUBLIC_COST_MINIMUM.md).
- [이번 검증 집계·입력/산출물/로그 해시](RELEASE-004-PUBLIC-COST-CLOSURE-08-MINIMUM-VALIDATION.json). [이전08 RESULT](RELEASE-004-PUBLIC-COST-CLOSURE-08-RESULT.md)는 수정하지 않음.

## 공식 근거와 비교 결론

현재 공식 문서는 조직·프로젝트 hard enforcement를 모두 설명한다. 추적 지출의 전파 지연이 있으며 정확한 최대 지연/초과 금액 보증은 확인되지 않았다. 따라서 provider cap은 서버 선예약을 대체하는 즉시 차단 장치가 아니다. 실제 계정 설정값·enforcement ON·전용 키/소비자 분리는 **UNKNOWN**, 설정 변경0이다. [OpenAI Spend limits](https://developers.openai.com/api/docs/guides/spend-limits).

08 witness는 rollback 감지 의도는 맞지만 동기 원격 ACK와 전체 원장 hash를 매 요청에 요구한다. 아직 실제 운영 어댑터도 없고 복원 순서가 복잡하다. 최소 구조는 별도 상시 witness 서비스0개로 줄이고, 한 서버/디스크를 쓰되 재시작 때 AI 가용성을 희생해 CLOSED에서 시작한다. stale snapshot의 running 값으로 자동 재개하지 않고 책임자가 독립 공급자 지출·미정산과 대조한다. 공급자 기록이 불충분하면 중단을 유지한다. 수동 재개 실수/키 유출/공급자 지연의 잔여 위험은 사라지지 않는다. 비용 견적이나 초과액의 임의 보장 숫자를 만들지 않았다.

M4A는 신뢰된 고정 FFmpeg로 완전 디코딩한 PCM 길이를 검증하고 그 검증본만 ASR로 전송하는 설계를 선택했다. 새 decoder·설치·실제 녹음 처리는0이다. 시간 metadata와 `-t` 잘라내기를 원본 길이 증명으로 사용하지 않는다. 바이너리 provenance, 제한된 자식 환경, timeout/출력 한도·자손0, 손상/길이위조 시험은 다음 통합 종료 조건이다. [FFmpeg 공식 배포](https://ffmpeg.org/download.html), [CLI](https://www.ffmpeg.org/ffmpeg.html).

Terra는 무료 공식 input-token counting API가 있으므로 자체 tokenizer 개발이 필수가 아니다. 전체 input/system/schema를 그대로 계수하고 최대 출력비를 더해 예약한다. 전체 model context를 예약하는 대안은 네트워크1회를 줄이지만 과예약/가용성 손실이 커 권고하지 않는다. 정책 maxInputTokens나 글자 수 추정을 실제 입력 상한의 증거로 오인하지 않는다. [공식 계수 비용·범위](https://help.openai.com/en/articles/4936856-understanding-and-counting-tokens).

## 실제 코드 변경

1. `OpenAiInputTokenCounter` 후보: 기존 meter와 요청 검사 공유, 고정 OpenAI counting URL, Terra/system/user/schema 유지, redirect/error 시 거부, timeout≤5초·동시≤2·응답4KiB·retry0. 서버 key는 명시적 의존성으로만 받으며 env/파일 자동 읽기 없음. 오류 body/사용자 입력 로그 없음. **runtime 미연결, 실제 API0회**; 모델/schema 호환·권한·지연은 아직 운영 증거가 아니다.
2. 서버 packager에 명시적 읽기 전용 installed-package root 지원. 기존 canonical node_modules 재사용, compiler lock 대조, install/link/copy0. 기존 content-addressed 산출물 불변 검사 유지.
3. Node target24.22.1과 불일치하던 gateway Blueprint/verification 예제·안내를 정렬. 이미 존재하던 타깃 버전을 맞춘 것이며 설치나 운영 설정 변경 아님.
4. 패키징 테스트 전용 좁은 자식 실행 허용 목록. 승인된 packager/check/합성 entry와 git HEAD 조회만 허용, 모든 Node 자식에 guard 전달, 환경 제거·외부 TLS/DNS/UDP·임의 프로세스·비밀 파일 차단. localhost mock만 사용. 기존 일반 offline guard는 변경하지 않음. 이는 검토된 테스트 코드의 process-level 경계이며 OS sandbox/완전 파일 격리 주장이 아님.
5. 이전 Gateway live-but-unready 기대를 신규 live startup exit1에 맞추고, synthetic HTTP bind를 loopback으로 한정. 제품 차단을 완화하지 않음.

구매/무료3·유료총33·12,900원·서버 사용자 DB·개인정보·Gateway live guard·witness·가입 제한은 그대로다. 보호 source나 기존 앱을 변경하지 않았다.

## 검증

**고유301 PASS / 실패0 / skip0 /17 suites**. 기존08 관련277 + 공식 계수18 + 배포 패키징6. 패키징 경계의 별도 선행 assert6개는301에 중복 가산하지 않는다. TypeScript694파일/진단0. canonical workspace:check1.1.9/88/v82 ancestor PASS, diff whitespace/민감정보 검사 PASS.

| 이전 미검증 패키징6건 | 이번 결과 |
|---|---|
| admission 정지·drain 후 DB close·5초 shutdown bound | PASS |
| 결정적 서버 전용 산출물·locked closure·비밀/모바일 파일 배제·runtime check | PASS |
| SQLite WAL backup·권한 폐기/사용량 보존·독립 reopen | PASS |
| missing/unrelated/corrupt DB 거부·기존 destination 덮어쓰기 금지 | PASS |
| 컴파일된 MOCK 서버 재시작·quota/revocation 보존·live 기동 exit1 | PASS |
| verification profile 분리·opt-in0·inert import·설정 누락 차단 | PASS |

최종 커밋에 바인딩된 두 artifact:

- gateway `2f2cbaf686309d42823f97a640df292499f0319804ac5e9161afae84d380bbb3` (입력163/payload162).
- verification `343b085baee647d7166067cf494374080ac7803f96d10dfd022607286d53c6d7` (입력164/payload163).
- sourceRevision은 모두 구현 `e040fe2...`, compiler6.0.3. manifest hash·입력·모든 payload hash 대조 PASS. 서버 전용 compile/합성 test이며 Android build 아님.
- **검증 호스트 Node24.15.0/Windows**, 배포 target은 **Node24.22.1/Linux**. 목표 환경 native package install/배포는 NOT_RUN. 이 차이를 숨기지 않으며 6건 PASS는 실제 Render readiness를 대신하지 않는다.

재현 명령(설치/운영 배포 없음):

```text
node scripts/validatePublicCostPackaging.cjs <EXISTING_INSTALLED_PACKAGES>
node <CANONICAL>/coordination/reports/RELEASE-003-VALIDATE.cjs <CANDIDATE> <EXISTING_INSTALLED_PACKAGES> typecheck
node <CANONICAL>/coordination/reports/RELEASE-003-VALIDATE.cjs <CANDIDATE> <EXISTING_INSTALLED_PACKAGES> test <VALIDATION의 files 경로>
npm run workspace:check   # canonical에서
```

중간 실패도 보존했다. 패키징 최초5/6은 non-loopback bind fixture가 guard에 막혔고 다음5/6은 의도된 exit1 뒤 stale stop assertion이었다. 둘 다 테스트 수정 후6/6. 대규모 회귀1회는 final JSON 없이 종료(exit 미수집), 분할 묶음1회는 **-1073740791 /0xC0000409**로 종료했다. root cause UNKNOWN이며 제품 코드를 추측 수정하지 않았다. 해당4suite를 개별 Node 프로세스에서 완료하고 나머지 최종 JSON도 확인해 고유16suite295개만 집계했다. native 종료 로그는 성공으로 바꾸지 않았으며 목표 Linux/Node 검증의 필요성을 남긴다.

## 남은 최우선 P0와 최소 후속

**최우선 P0 한 가지: 실제 전용 OpenAI 프로젝트 한도와 단일 키/서버 운영 계약의 증거가 없다.** 다음 첫 조치는 공급자·Render의 비밀을 제외한 한도/enforcement·key project 범위·다른 소비자 유무·Gateway key 제거 계획·instance/worker1·책임자 정보를 읽기 전용으로 확인하는 것이다. 실제 key값이나 고객 자료는 필요 없다. 설정 변경은 별도 승인 대상이다.

남은 작업은 세 단계로 묶는다:

1. 위 운영 계약과 공급자 지연의 잔여 위험/예산 여유를 확정한다.
2. 동일 후보에서 신뢰된 FFmpeg, 실제 Terra 계수 계약, 재기동 HOLD·프로세스별 재개/복구 대조를 통합하고 합성 장애 시험을 완료한다. **이 증거를 검토한 후에만 witness 제거/대체**를 승인한다. 새 자동 복구/다중 서비스/자체 decoder/tokenizer 개발은 필요 없다.
3. target runtime 패키지 확인과 중단·복구 훈련, 상품/기존 구매권/환불·RTDN·유료탈퇴/백업·법률고지/앱 E2E를 하나의 출시 점검으로 묶어 검토한다. 실제 운영 배포·유료 호출·실결제·Play 공개는 따로 승인받고 자동 진행하지 않는다.

## 보존·종료

기존08·07, 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, 서버 원본 `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 및 QA APK/실패 기록 보존. 실제 API(무료 계수 포함)·키/운영 DB 직접 접근·실결제·운영 배포·Play/기기·FFmpeg 실행·모바일 재빌드 모두0. 기존 파일 삭제0; 기존 테스트의 고유 합성 임시물 정리만 수행했다.

변경12파일 전체75,564bytes, 후보 dist981파일8,801,636bytes, 이번 raw log17,050bytes를 metadata로 측정했다. 이 수치는 논리 파일 크기이며 실제 디스크 확보량/순증가량이 아니다. 사전 동일범위 실측이 없어 증감 불가. canonical node_modules는 읽기만 했고 전수 캐시/temp scan 없음. 공식 보고서/소스/합성 검증 증거 C등급 보존, 삭제/자동 청소 승인 없음.

`AAB_READY=false`, `PRODUCTION_NO_GO`, signed AAB0/1·별도 graph0/1 유지. TASK-026/028 및 Track B HOLD. CURRENT를08 후속 REVIEW로 갱신하고 일반 push/remote SHA 확인 뒤 종료. 다음 TASK 자동 시작/발행 없음.
