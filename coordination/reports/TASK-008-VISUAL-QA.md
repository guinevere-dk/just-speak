# TASK-008 실제 Android 시각 검수

구현 `9416a7809fe5370992db8a230a980eb6c395de39` / **PRODUCTION_GO=false**. 아래 결과는 QA SYNTHETIC 화면에 한정한다. 실제 인증/Play/AI 성공 E2E가 아니다.

## 환경과 범위

새 `Task008Isolated` (`emulator-5576`, Android36/google_apis/x86_64)를 고유 산출물 폴더에 만들고 debug devLocal APK를 최초 설치했다. 기존 Task007Isolated/JustSpeakQa07D/개인 기기는 접근하거나 덮어쓰지 않았다. install -r, clear, uninstall, snapshot 초기화는 사용하지 않았다. Wi-Fi와 mobile data OFF, airplane enabled, 외부 proxy/DNS 차단 상태에서 localhost:8097 Metro만 ADB reverse로 연결했다.

실제 물리/오버라이드 크기와 density160·font_scale1.8을 기록했다. 320×1000, 360×1000, 600×1000 원본 PNG이므로 화면 폭은 각각 320/360/600dp다. APK SHA256은 `7cc2df4b670493ce71fad64b6cd04bc532c32cf2aa40602a7004ca8c226ee0c5`이며 크기는 56073720 bytes다. 셸 APK와 별도로 최종 Metro JS 해시를 증거 JSON에 포함했다.

## 세부 상태 × 폭

| 상태 | 320dp / 1.8 | 360dp / 1.8 | 600dp / 1.8 |
| --- | --- | --- | --- |
| S1 잔액·가격 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 |
| S2 결제 대기 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 |
| S2 연결 실패 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 |
| S2 조회 중 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 |
| S3 환불 부채 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 |
| S4 청소년 구매 제한 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 |
| S4 연령·서비스·청소년 안내 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 |
| S5 삭제 본문·상세 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 |
| S6 reviewOnly | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 |
| S6 confirm/cancel | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 | 렌더·끝·복귀 확인 |

- S1: 무료3/구매15/예약2, 총 남음18과 사용 가능16을 분리. 예시 조회일/다음 무료 갱신일, 5/15/30회 및 2,900/6,900/11,900원·회당 가격 확인. 새 구매는 비활성.
- S2: 예약/결제 대기, 조회 중, 연결 실패를 각각 표시. 미확인 잔액은 `—`이며 0으로 바꾸지 않음. 재시도는 거절하는 presentation controller만 호출하고 이유 표시.
- S3: 환불 부채4와 구매0/무료3. 무료 우선/최종 결과 시 차감/자동 결제 없음/만료 없음/환불 및 보존 안내 끝까지 확인. 링크/복원 비활성.
- S4: 세 연령대 선택, 16세 미만 가입·온라인 제한, 16~18세 이용 허락과 결제 동의의 구별, 19세 이상 정책상 성인 안내. 서비스·청소년 안내 펼침/Back/보호자 버튼 비활성. 연령 등록 없음.
- S5: 실제 삭제 안내의 본문·상세·요청 접수≠완료·노트/녹음/외부 백업 보존·구매/환불 설명. 삭제·메일·백업 이동 비활성, 펼침과 닫기/Back 확인.
- S6: 실제 `AiDataDisclosureNotice`의 reviewOnly 및 confirm/cancel 변형. 고지 버전5. 끝 문장/버튼에 도달하고 확인은 비활성, 취소/닫기는 복귀. acknowledgement 저장/dispatch 없음.

37개 핵심 원본을 확대해 30개 상태×폭 조합을 모두 직접 확인했다. 모든 수집 프레임의 문장을 하나씩 검수했다는 의미는 아니다. 화면 폭/큰 글자에 따른 가격 숫자, 본문 줄바꿈, 겹침/말줄임, 스크롤 끝과 마지막 CTA, modal Back·닫기·재진입을 원본 픽셀과 UI 계층으로 확인했다. 공통 production 레이아웃 수정은 필요하지 않았다. 합성 라벨을 모달 스크롤 밖에 고정한 이후 연령·삭제·AI 모달은 모두 재검증했다. 영향이 없는 가격/잔액 경로의 완료 캡처는 재사용했다. 초기 탐색, React key 경고 수정 전, 최초 S3의 구매 잔액 예시, 표시 고정 전 모달, 개발 reload/중단으로 완주하지 않은 캡처는 최종 상태 행렬에 합산하지 않았다.

최종 완료 시나리오 원본 300장 및 나머지 탐색 원본의 경로·SHA256·bytes는 [EVIDENCE](TASK-008-EVIDENCE.json)에 있다. `acceptedScenarioCapture=true`만 최종 행렬의 캡처다. XML은 보조 증거이며 그림을 대체하지 않는다. 전체 PNG를 Git에 올리지 않았다.

## 공개 대표 원본 6장

- [S1-prices-320.png](evidence/TASK-008/S1-prices-320.png)
- [S2-unknown-balance-360.png](evidence/TASK-008/S2-unknown-balance-360.png)
- [S3-refund-debt-320.png](evidence/TASK-008/S3-refund-debt-320.png)
- [S4-age-policy-600.png](evidence/TASK-008/S4-age-policy-600.png)
- [S5-deletion-360.png](evidence/TASK-008/S5-deletion-360.png)
- [S6-ai-confirm-disabled-600.png](evidence/TASK-008/S6-ai-confirm-disabled-600.png)

각 원본을 시각 확인한 후 그대로 복사했다. QA 표시가 보이며 이메일/연락처/실사용자 식별정보/토큰/녹음은 없다. 공개 문의처가 있는 다른 안내 화면은 로컬 해시 증거로만 남겼다. 이미지 합성/재그리기/마스킹은 하지 않았다.

## 부작용과 보존·종료

30개 세부 상태 검증 전후 신규 guest SQLite 2파일의 SHA256이 동일했다. 그 후 기존 DEV 예시 버튼을 명시적으로 눌러 이 새 AVD에만 노트 2개·답변 3개·생성 톤 2개를 준비했다(미리보기 진입 시 자동 생성 아님). 세 폭의 닫기/재진입/Back 및 앱 완전 재시작 후 SQLite 2파일과 합성 음원 2파일, 총 4파일의 bytes/SHA256이 모두 동일했다. 기존 개인 자료/다른 AVD는 접근하지 않았다. 재시작 후 guest 화면에서 시작하고 새 미리보기는 목록부터 열리는 것도 확인했다.

자동 부정 검사는 native gate OFF/production 상대 import graph, 실제 계정·Play client·fetch·SQLite·Linking 차단, 구매·삭제·AI 확인·연령 등록 버튼의 반복/캡처된 콜백, 닫기·재진입·상태 초기화를 포함한다. 새 AVD에서는 비활성 UI를 눌러도 외부 앱/성공 영수증/삭제 완료로 전환되지 않았다. 실제 운영 호출 0을 운영 로그로 조사한 검증은 아니다.

검증 후 1080×1920/density420/font_scale1.0으로 복원했다. Wi-Fi0/mobile0/airplane enabled를 재확인하고 이 AVD의 tcp:8097 reverse만 제거했다. Task008Isolated 및 이번 Metro PID만 종료했으며 localhost8097 listener도 종료됐다. 설치 APK가 빌드 APK와 동일하고 최종 재시작 후 JS 번들 해시도 동일함을 확인했다.

기존 Android app/build/outputs의 2개 파일은 2026-10-25 UTC 수정 시각을 유지했다. 기존 격리 wrapper의 settings autolinking cache는 불변이고 safe-area codegen 14파일이 기존 캐시와 동일했다. 새 QA 데이터와 모든 산출물은 삭제하지 않았다.

## 미실행 경계

실계정 로그인/연령 등록, 실제 Play 가격·구매 창·환불/RTDN, 실제 삭제 POST/이메일/완료, AI 전송·동의 영속 저장, ARM64/서명 AAB/Play/Render/Firebase 운영은 **NOT_VISUALLY_VERIFIED / 실행 금지 범위**다. 이번 합성 검증은 이 승인이나 증거를 대신하지 않는다.
