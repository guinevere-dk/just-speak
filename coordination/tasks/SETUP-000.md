# SETUP-000 — ChatGPT ↔ Codex GitHub 협업 체계 구축

- 지시 출처: 2026-10-30 사용자 채팅의 SETUP-000 요청을 보존한 초기 지시서
- 권장 모델 및 추론 수준: GPT-6.1 Sol / Medium
- 대상 저장소: https://github.com/guinevere-dk/just-speak
- 대상 브랜치: `codex/isolated-learning-transfer`

## 목표

ChatGPT가 작업 지시·검토를 맡고 Codex가 구현·검증·보고를 맡는 GitHub 파일 기반 협업 체계를 만든다. 사용자는 Codex에게 “지시서 읽어”, ChatGPT에게 “완료”를 전달한다.

## 수정 범위

`coordination/PROTOCOL.md`, `coordination/CURRENT.md`, `coordination/tasks/`, `coordination/reports/SETUP-000-RESULT.md`를 생성한다. 다음 작업 작성을 위한 지시서 양식을 포함한다.

## 금지 범위

앱 소스코드, 결제 로직, 서버, Play 배포 설정을 변경하지 않는다. AGENTS.md의 안전 규칙을 준수하고 기존 사용자 데이터·미커밋 변경을 보존한다. 파괴적 Git 명령 및 force push를 사용하지 않는다.

## 완료 조건

1. 역할, 문서 작성 규칙, 상태 전환, Git 동기화·충돌 방지, 모델 선택을 PROTOCOL에 기록한다.
2. CURRENT에 필수 항목과 다음 작업 대기를 표시한다. 초기 설정 상태는 REVIEW이며 ChatGPT가 PASS 또는 REWORK를 결정한다.
3. 결과보고서에 실제 변경, 구현 SHA, 검증 결과, 미완료·위험 사항을 기록한다.
4. 변경을 지정 브랜치에 커밋·푸시하고 원격 반영을 확인한다.
5. 사용자에게 “완료”와 커밋 SHA·생성 파일 목록을 간단히 알린다.

## 테스트 조건

- `npm run workspace:check`로 기준 폴더·브랜치·계보·버전을 확인한다.
- 작업 전 로컬·원격 Git 상태와 기존 변경 충돌 여부를 확인한다.
- `git diff --check` 및 생성 파일의 필수 항목·문서 내부 링크·상태 권한을 확인한다.
- 커밋 변경 파일이 `coordination/`로 한정되는지, 푸시 후 로컬 HEAD와 원격 브랜치 SHA가 일치하는지 확인한다.
- 문서만 변경하므로 앱 컴파일·단위·Expo 검증은 실행하지 않고 보고서에 사유를 기록한다.
