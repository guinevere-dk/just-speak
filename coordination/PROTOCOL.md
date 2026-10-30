# ChatGPT ↔ Codex GitHub 협업 규약

## 기준과 역할

- 저장소: https://github.com/guinevere-dk/just-speak
- 작업 브랜치: `codex/isolated-learning-transfer`
- 로컬 기준: `C:\Users\Guiny\Documents\ChatGPT\just-speak`
- 기존 `AGENTS.md`의 제품·데이터·과금·안전 규칙을 준수한다.
- ChatGPT: 문제 분석, 우선순위 결정, 지시서 작성, 모델·추론 수준 지정, 코드와 결과보고서 검토, PASS 또는 REWORK 결정.
- Codex: 원격 지시서 확인, 지정 범위 구현, 검증, 커밋·푸시, 결과보고서 작성. 자체적으로 최종 PASS를 선언하지 않는다.
- 사용자는 Codex에게 **“지시서 읽어”**, ChatGPT에게 **“완료”**를 전달한다. 에이전트 사이의 작업 내용과 검토 근거는 이 디렉터리에 기록한다.

## 파일과 작성 책임

- `CURRENT.md`: 현재 작업 ID, 지시서 경로, 권장 모델·추론 수준, 상태, 구현 커밋, 보고서 경로, ChatGPT 검토 결과를 가리키는 단일 진입점이다. 한 번에 하나의 작업만 활성화한다.
- `tasks/<작업 ID>.md`: ChatGPT가 작성한다. `tasks/TEMPLATE.md`를 복사해 목표, 수정 범위, 금지 범위, 완료 조건, 테스트 조건을 구체화한다. 기존 작업 ID를 다른 작업에 재사용하지 않는다.
- `reports/<작업 ID>-RESULT.md`: Codex가 실제 변경 내용, 구현 커밋 전체 SHA, 테스트 명령·결과, 미완료 사항, 남은 위험·확인 사항을 기록한다. 실행하지 않은 검증을 통과로 기록하지 않는다.
- SETUP-000 지시서는 사용자가 이 채팅에 제공한 초기 설정 요청을 저장한 예외다. 이후 지시서는 ChatGPT가 작성한다.

## 상태 전환

| 상태 | 의미 | 설정 주체 |
| --- | --- | --- |
| READY | 지시서 작성 완료, Codex 실행 대기 | ChatGPT |
| REVIEW | 구현·검증·결과보고서가 푸시되어 검토 대기 | Codex |
| PASS | 코드와 보고서 검토 통과 | ChatGPT |
| REWORK | 구체적인 보완 지시가 있는 재작업 요청 | ChatGPT |
| BLOCKED | 충돌, 미커밋 변경, 권한·환경 등으로 진행 불가 | 문제를 확인한 주체 |

- 기본 흐름은 `READY → REVIEW → PASS`다. 보완은 `REVIEW → REWORK → REVIEW`다.
- Codex는 READY 또는 REWORK 작업만 실행한다. REWORK에서는 ChatGPT가 남긴 보완 범위와 테스트 조건을 따른다.
- REVIEW 또는 PASS이면 같은 작업을 다시 실행하지 않고 검토 또는 새 지시서를 기다린다. 지시서가 없거나 불명확하면 임의로 작업을 만들지 않는다.
- BLOCKED에는 원인·확인 근거·재개 조건을 기록한다. 해소 후 ChatGPT가 지시서와 READY 또는 REWORK를 명시한 뒤 재개한다.
- PASS 후 다음 지시서가 없으면 기존 작업의 PASS를 유지하고 다음 작업 대기를 표시한다. 초기 설정의 REVIEW도 검토와 다음 지시서를 기다리며, 별도의 가짜 READY 작업을 만들지 않는다.
- Codex의 완료 상태 상한은 REVIEW다. PASS와 REWORK는 ChatGPT만 결정한다.

## “지시서 읽어” 실행 절차

1. `AGENTS.md`를 읽고 `npm run workspace:check`를 실행한다. 작업 경로, 브랜치, 원격 URL, `git status --short --branch`로 기존 변경을 확인한다.
2. `git fetch origin codex/isolated-learning-transfer`로 원격 변경을 확인한다. 미커밋·미추적 변경이 있으면 덮어쓰기, 자동 stash, 자동 커밋 없이 중단하고 보고한다. fetch조차 불가능하면 원격 최신 여부를 확인하지 못했다고 보고한다.
3. 작업 트리가 깨끗하고 지정 브랜치에 있을 때만 로컬과 원격 이력을 비교한다. 뒤처진 경우 `git merge --ff-only origin/codex/isolated-learning-transfer`로 동기화한다. 분기되었거나 설명되지 않은 로컬 전용 커밋·다른 브랜치가 있으면 자동 병합·체크아웃·푸시 없이 보고한다.
4. 동기화한 `coordination/CURRENT.md`와 연결 지시서를 읽는다. 작업 ID·상태·경로·모델 및 범위가 일치하는지 확인하고, 관련 `docs/STATUS.md`, `docs/IMPLEMENTATION.md`와 변경 대상 파일만 집중 참조한다.
5. 지정 범위만 구현하고 지시된 검증을 수행한다. 범위 밖 문제는 보고서에 남기고 임의로 수정하지 않는다. 필수 검증 실패나 필수 작업 미완료는 성공으로 숨기지 않고 BLOCKED와 재개 조건을 기록한다.
6. 변경 목록·diff·비밀값 포함 여부를 확인하고 대상 파일만 명시적으로 stage한다. 검증된 구현을 먼저 커밋하여 전체 SHA를 확보한다.
7. 보고서에 구현 SHA를 기록하고 CURRENT의 구현 커밋·보고서 경로·상태 REVIEW·검토 대기를 갱신해 별도 커밋한다. 보고서가 포함된 커밋 자신의 SHA는 기록하지 않는다. REWORK 시 과거 구현 SHA와 검증 기록을 보존하고 새 구현 SHA를 추가한다.
8. 푸시 직전에 원격을 다시 확인한다. 그 사이 원격이 바뀌면 무조건 푸시하거나 자동 재배치하지 않고 충돌 가능성을 보고한다. 확인한 브랜치에 일반 `git push origin HEAD:refs/heads/codex/isolated-learning-transfer`를 실행한다.
9. 푸시 성공과 원격 브랜치 SHA를 확인한 뒤 사용자에게 **“완료”**, 구현·보고서 커밋 SHA와 파일 목록을 간단히 알린다. 로컬의 REVIEW는 푸시 준비 상태이며, 원격 확인 전에는 전달 완료라고 주장하지 않는다.

## 충돌과 예외 처리

- force push, `git reset --hard`, `git clean` 등 파괴적 명령을 사용하지 않는다. 사용자 변경, DB, 개인 음성, Git 제외 설정·서명키·테스트 입력을 보존한다.
- 로컬 변경이나 충돌 때문에 안전한 문서 커밋도 불가능하면 파일을 덮어써 BLOCKED를 남기지 않는다. 채팅으로 원인과 작업 상태 갱신 불가를 보고하고 사용자 또는 ChatGPT의 해결을 기다린다.
- 푸시 실패 시 로컬 커밋을 보존하고 실패 원인과 SHA를 보고한다. 원격 결과보고서가 올라갔다고 주장하지 않는다.
- ChatGPT는 같은 브랜치의 CURRENT, 지시서, 보고서, 실제 구현 diff를 읽고 완료 조건과 검증 근거를 확인한다. 검토한 구현 SHA와 판단 이유를 CURRENT에 기록한다. REWORK일 때는 기존 지시서에 보완 사항을 추가하고, PASS 후 새 작업은 새 ID로 READY를 작성한다.
- 운영 비밀값·토큰·개인 녹음·DB를 지시서나 보고서에 싣지 않는다.
- 실제 Play 스토어 공개, 실결제 실행, 운영 서버 변경은 별도 명시적인 지시가 있어야 한다. 유료 API·클라우드 빌드·유료 자원 활성화 금지 등 AGENTS의 안전 규칙은 계속 적용한다.

## 모델 선택

- 작업별 지시서의 권장 모델과 추론 수준을 기준으로 한다. 이번 SETUP-000은 사용자 지정 `GPT-6.1 Sol / Medium`이다.
- 작업별 지정이 없으면 AGENTS.md의 모델 운영 원칙을 따른다. ChatGPT는 위험도와 범위를 고려해 각 지시서에 모델·추론 수준을 명시한다.
- 실제 사용 모델·추론 수준은 확인 가능한 정보만 보고한다. 세션에서 전환할 수 없거나 권장 모델을 사용할 수 없으면 그 차이를 알리고, 해당 모델이 필수 조건이면 BLOCKED로 보고한다. 실행하지 않은 모델을 사용했다고 기록하지 않는다.
