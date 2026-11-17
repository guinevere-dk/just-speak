# 관리 예산 연결용 자격증명 인계 — 2026-11-17

서버 자동 예산 연결에 필요한 사용자 작업만 정리한다. 이 문서는 키 발급·OAuth 동의·메일 수신·운영 활성화 성공 증거가 아니다. 비밀값은 채팅·Git·보고서·터미널 명령 인자에 넣지 않고, 해당 Account 서비스의 Render 비밀 환경변수에 직접 입력한다. 기존 자격증명을 임의로 교체하거나 폐기하지 않는다.

## Gmail: 발신 계정의 전송 권한만 연결

[현재 구현](../src/server/admin/budgetConnections.ts)은 **수신자를 `support.dksoft@gmail.com`으로 고정**한다. 발신자는 `/users/me/messages/send`에 사용한 **OAuth 동의 계정**이며 코드로 같은 주소에 고정하지 않았다. 운영 지원 계정에서 발신하려면 사용자가 동의 화면에서도 `support.dksoft@gmail.com`을 선택한다. 다른 계정으로 동의하면 그 계정이 발신자가 된다. [`me`의 의미](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send)를 따른다.

[토큰 계약](../src/server/accounts/managedBudgetRuntime.ts)은 `VERORY_BUDGET_GMAIL_OAUTH_JSON` 안의 **`clientId`, `clientSecret`, `refreshToken`, `scope` 네 필드만** 허용한다. `scope`는 정확히 `https://www.googleapis.com/auth/gmail.send`다. 읽기·수정·전체 메일 권한은 필요하지 않다. 이 scope는 Google의 민감 권한이며, 유출 시 해당 계정 명의의 메일 발송에 악용될 수 있다. 코드의 수신자 고정은 유출된 토큰 자체의 권한을 제한하지 않는다. [공식 Gmail scope 목록](https://developers.google.com/workspace/gmail/api/auth/scopes)

1. 사용자가 Google Cloud의 기존 `verory` 프로젝트에서 Gmail API 활성 상태와 사용할 **Web OAuth client**를 확인한다. [기존 공개 기록](VERORY_GOOGLE_READY_V28_2026-10-11.md)에 Web client 존재는 기록되어 있지만, Gmail 활성화·전송 동의·호환 refresh token 보유 증거는 아니다. 적합한 client가 없을 때만 전용 Web client를 준비한다. 서비스 계정, 새 IAM 역할, 도메인 전체 위임, Android/Firebase 설정 변경은 이 경로에 필요하지 않다.
2. 사용할 Web client의 허용 redirect URI에 `https://developers.google.com/oauthplayground`를 등록한다. [공식 OAuth Playground](https://developers.google.com/oauthplayground/) 설정에서 **자기 client 사용**, 서버 방식, Offline을 선택하고 해당 client 정보를 직접 입력한다.
3. 위 `gmail.send` 한 scope만 요청한다. 사용자가 발신 계정 선택·로그인·추가 인증·전송 동의를 직접 마친 뒤 인증 코드를 토큰으로 교환한다. 발급된 refresh token과 **그 토큰을 발급한 동일 client**를 네 필드 JSON으로 Render의 `VERORY_BUDGET_GMAIL_OAUTH_JSON`에 직접 입력한다. 동의에 사용한 실제 scope도 확인한다. 넓은 권한의 토큰을 JSON의 scope 문구만 바꿔 전송 전용으로 취급하지 않는다. [Offline/refresh token 계약](https://developers.google.com/identity/protocols/oauth2/web-server)

Playground 기본 client의 refresh token은 24시간 후 철회되므로 **자기 client**를 사용한다. [Playground 안내](https://developers.google.com/oauthplayground/) 또한 외부 앱의 Google Auth Platform 상태가 **Testing**이면 Gmail 동의와 refresh token은 7일 만료 대상이다. 지속 운영에는 적절한 **In production** 상태가 필요하며, 이는 Play 앱 공개 배포와 별개다. 개인 사용 예외가 적용될 수 있으므로 전체 앱 심사나 추가 GCP 권한을 일괄 요구하지 않는다. In production도 사용자 철회 등 모든 만료 사유를 없애지는 않는다. [게시 상태와 만료](https://support.google.com/cloud/answer/15549945?hl=en), [검증 예외](https://support.google.com/cloud/answer/13464323/)

## Render: 예산 관측에 필요한 읽기 범주만 선택

Render 호출은 `budgetConnections.ts` 자체가 아니라 [인프라 모니터](../src/server/admin/infrastructureMonitor.ts)에 있다. `https://api.render.com/v1`에서 아래 GET만 호출하고, 서비스 변경·배포·비밀값 조회는 하지 않는다.

| 실제 코드 요청 | 키에서 필요한 최소 읽기 범주 |
|---|---|
| `/services/{id}` | Services의 서비스 설정 조회 **Read** |
| `/disks/{id}` | 디스크 메타데이터 조회. 아래 권한 매핑 확인 조건 적용 |
| `/metrics/disk-usage?...` | Monitoring **Read** |
| `/postgres/{id}` | `postgresIds`가 비어 있지 않을 때만 **Postgres instances / Read** |

사용자는 Render **Account Settings → Create API key**를 직접 열고 대상 **workspace 하나**를 선택한다. 권한을 모두 끈 상태에서 위 범주만 켜고 생성한다. **Enable read-only / Enable all은 사용하지 않는다.** 환경변수·secret files, environment groups, Postgres credentials/connection details·backups, Key Value credentials, 배포·실행·쓰기 권한은 제외한다. [공식 scoped API key 권한표](https://render.com/docs/api-keys)

공식 표에는 독립적인 Disks 권한이 없고, [공식 OpenAPI](https://api-docs.render.com/openapi/render-public-api-1.json)에도 해당 GET의 scope 매핑이 없다. 서비스 설정 Read로 디스크 조회가 가능한지는 **발급 후 대상 GET 확인 전까지 미검증**이다. 부족하면 [Retrieve disk의 403 `insufficient_token_scope`](https://api-docs.render.com/reference/retrieve-disk)에 명시된 최소 scope를 대조하며, 전체 읽기·쓰기·비밀 권한으로 우회하지 않는다.

생성된 키는 `RENDER_READONLY_API_TOKEN`에 직접 입력한다. 환경변수 이름만으로 읽기 전용이 보장되지 않는다. Monitoring Read에는 로그·이벤트 조회도 묶이며, scoped key도 선택한 workspace의 해당 범주에 접근하므로 코드의 ID 목록보다 권한이 넓다. 세부 권한 UI가 아직 제공되지 않는 workspace에서는 광범위한 classic key를 동등한 대안으로 취급하지 않는다. [공식 범위와 classic key 차이](https://render.com/docs/api-keys)

이번 세션의 API-key 생성 창 열기는 **자동 승인 검토가 민감한 권한 부여 흐름으로 거부**했다. 따라서 창 열기·권한 확인·생성은 사용자가 직접 해야 한다. 생성된 키 원문을 대화에 전달할 필요는 없다.

## 작업자에게 돌아올 완료 정보

사용자는 비밀값 대신 **Render 대상 workspace와 선택한 읽기 범주, Gmail 발신 계정·실제 승인 scope·게시 상태, 두 환경변수 입력 여부**만 알려 준다. 작업자는 대상 인프라 GET 권한·응답과 Gmail 토큰 갱신·실제 알림 수신을 확인하고, 유효 요금표·정책·기존 비용 대사 및 소유자 재개 조건을 이어서 검증한다. 자격증명 입력만으로 자동 한도 가동 완료라고 보고하지 않는다. 나머지 계약은 [예산 운영 문서](AI_BUDGET_OPERATIONS.md)를 따른다.
