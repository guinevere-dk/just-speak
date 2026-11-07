# RELEASE-004-HOSTED-GRAPH-03 — 공개 진단기 오프라인 관측 보강

- **작업 ID:** RELEASE-004-HOSTED-GRAPH-03
- **작성자 / 상태:** ChatGPT / READY
- **권장 모델:** GPT-6 Astra Ultra (High). 권장이지 필수 실행 조건은 아님.
- **대상 브랜치:** `codex/isolated-learning-transfer`
- **직전 REVIEW SHA:** `7c75869f6490359ca969a5e1898a2c41501c5a2e`
- **선행 증거:** [HG02 결과](../reports/RELEASE-004-HOSTED-GRAPH-02-RESULT.md) · [기존 집계](../reports/RELEASE-004-HOSTED-GRAPH-02-EVIDENCE/summary.json)

## 목표

HG02의 1회 GitHub-hosted 진단은 driver 공통 720초 만료로 probe 진입 0회·실제 release graph 미확보로 끝났다. 실제 Gradle 단독 실행시간 및 Node 오류의 원인은 미확정이며, `COLLECTION_REJECTED`는 수집기 상위 예외 처리에 의해 구체 원인이 소실됐다. **새 CI·Gradle 실행 없이** 공개 관측기의 정보 손실을 수정하고 합성 fixture로 검증한다. **이 작업만으로 그래프가 확보됐다고 주장하지 않는다.**

## 허용 변경

- `scripts/hosted_graph02/execute.py`의 진단·수집기 및 필요한 최소 보조 파일
- `tests/hosted_graph02/`의 합성 fixture·회귀 테스트
- 필요한 공개 진단 문서, 결과보고서 및 `coordination/CURRENT.md`
- 기존 지시의 공개 데이터 스키마와 호환되도록 확장하되 기존 증거를 덮어쓰지 않는다.

## 세부 작업

1. **단계별 단조시계 측정:** `DOWNLOAD_PINNED_GRADLE`, `INSTALL_LOCKED_PUBLIC_NPM`, `GRADLE_FIRST_OBSERVATION`, 오류 분류, 캐시 수집 각각의 시작·종료·경과시간을 고정 키의 정수 밀리초 또는 소수 초로 기록한다. 공통 deadline 720초와 Gradle 실제 실행 구간을 명확히 구분하고, 미진입·중단·시간 초과는 null/상태코드로 표현한다. 실행 시간이 없으면 0초로 둔갑시키지 않는다.
2. **오류 분류 정밀화:** 기존 `NODE_AUTOLINKING_FAILED` 정규식과 다른 고정 분류를 오탐/중첩 가능성 중심으로 재검토한다. 확실히 식별 가능한 공개 module ID, 오류 종류, 단계, 종료상태만 명시적 allowlist 검증 후 정제된 JSON에 싣는다. 추정 신호와 확정 오류를 분리하고 불명확하면 `UNKNOWN`. raw 로그, 예외 전문, 절대 경로, 환경변수·자격 증명 출력 금지.
3. **캐시 실패 원인 보존:** `observed_artifacts`의 경로 형식·링크·hash/read·파일 수·byte limit 실패를 구분한다. 첫 비정상 항목 때문에 전체 오류가 `COLLECTION_REJECTED` 하나로 뭉개지지 않도록, 안전한 고정 errorCode, 단계, 처리/거부 건수, 부분 수집 여부를 별도 공개 스키마에 남긴다. 안전하지 않은 원본 경로·파일명·파일 내용은 노출하지 않는다. 수집 미완료를 `cacheInventoryComplete=true`로 표시하지 않는다.
4. **오류 독립성:** Gradle graph 부재·metadata 파싱·cache 오류 중 하나가 다른 독립된 관측 결과를 삭제하거나 성공으로 바꾸지 않도록 한다. `public_json`의 create-new 정책과 원본/패치 SHA 검증을 유지한다.
5. **소급 주장 금지:** HG02 receipt의 `EXECUTION_DEADLINE`, `NODE_AUTOLINKING_FAILED`, `COLLECTION_REJECTED`만으로 실제 실패 module·시간 지연 지점을 확정하지 않는다. HG02의 137좌표·201artifact는 FIRST_OBSERVATION_UNVERIFIED로 유지한다.

## 오프라인 검증 및 완료 조건

- 정상/타임아웃/조기 실패/단계 미진입/잘못된 cache 경로·link·파일 읽기 실패·제한 초과·중복 evidence·비밀정보 유사 문자열을 넣은 합성 fixture 회귀를 만든다.
- 새 스키마가 고정 필드만 출력하고 개인정보·비밀정보·raw 로그를 배제하는지 검증한다.
- 기존 `tests/hosted_graph02`, `tests/hosted_graph`, `tests/public_closure` 회귀 121개를 유지하고, 신규 테스트의 실행 명령·통과수를 정확히 보고한다.
- `npm run workspace:check`를 지정 원본 작업공간에서 실행한다. 필요 입력/환경이 없어 실행 불가하면 NOT_RUN 사유를 기록한다.
- 기존 HG02 증거를 읽기 전용 fixture로 사용해 *현재 자료로 알 수 있는 것/없는 것*을 표로 작성한다.
- 다음 실제 CI 실행에서 시간·오류 관측을 개선할 수 있어야 한다. **실제 그래프 수집 성공을 완료 조건으로 삼지 않는다.**

## 명시적 금지

- GitHub Actions dispatch/재실행, Gradle 프로세스 호출, APK/AAB 빌드·서명·설치
- 기본 브랜치 workflow 등록·수정·삭제, 사용자 원본 및 비밀 파일 복사, 외부 cache 취득·재사용
- frozen 앱88 `0e632c59d775e072936044d5dce247ae74fb8cc2`, runner `b48b187cc959e177dea71d8363c3daacdee7bfad`, server `8d31ca303c7ab3cc40b910c667c013d537d5f9bf` 수정
- P12/DPAPI/Firebase·운영 DB·녹음·Flip5/AVD·Play/Render 접근
- TASK-026/028, Track B 재개, 원본 증거 삭제, 무단 병합·force push, 유료 외부 서비스 사용
- 기존 HG02 hosted/Gradle 1/1 승인 재사용. **AAB build/sign 0/1 승인은 미소진 유지.**

`AAB_READY=false`, `PRODUCTION_NO_GO` 및 기존 HOLD를 유지한다.

## 결과 제출

`coordination/reports/RELEASE-004-HOSTED-GRAPH-03-RESULT.md`에 수정 근거, 정확한 errorCode/시간 기록 schema, 합성 테스트 결과, HG02 소급 불가능 항목, 다음 CI 1회 실행의 시간/비용/리스크 평가를 기록한다. 변경한 대상만 커밋하고 `coordination/CURRENT.md`를 REVIEW로 업데이트하여 일반 push 후 원격 SHA를 확인한다. **추가 CI는 별도 사용자 승인 전 절대 시작하지 않는다.** 다음 TASK 없이 중단한다.

## ChatGPT 검토

지시서 발행 시점: READY. 구현 및 결과보고서가 원격에 올라오기 전 PASS 아님.
