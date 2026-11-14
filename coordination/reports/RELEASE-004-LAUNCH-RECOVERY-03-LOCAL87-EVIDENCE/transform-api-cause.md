# transform-api 오프라인 실패 원인 및 미적용 후보

판정: **원인 확인, 최소 수정 후보 검증 완료, 실제 Gradle 재검증은 미실행.**

## 확인된 원인

실제 1회 빌드는 `react-native-safe-area-context`의 buildscript classpath 구성에서 `transform-api-2.0.0-deprecated-use-gradle-api.jar`를 오프라인 캐시에서 찾지 못해 종료했다. React Native와 Expo Gradle 플러그인의 Kotlin 컴파일은 진행됐고, 앱 AAB는 생성되지 않았다. 이 실패는 확인된 앱88 소스 또는 native 컴파일 오류가 아니다. 앱 자체의 이후 빌드 성공 여부는 아직 검증되지 않았다.

이번 새 작업 캐시 준비 과정에서 기존 정책에 없던 Maven Central 변형을 보존 격리했지만, 복사한 Gradle 메타데이터에는 그 파일의 경로가 남았다. **이 준비 변경이 해당 저장소의 캐시 참조를 끊었다.** Google Maven 변형이 같은 GAV로 남아 있어도 오프라인 Gradle이 Central의 저장소별 참조를 자동으로 대체하지 못했다.

- `module-artifact.bin` offset 75514: Central 변형의 `85bee1acea9e27152b920746c68133b30b11431` 경로가 남음.
- `resource-at-url.bin` offset 311940/312269: 같은 파일 경로와 Maven Central URL 및 SHA1이 인접 기록됨.
- Google 변형 경로 `47f6c56527c42425742fa9b56ffd3fd80763fe03`은 Google Maven URL과 별도로 기록됨.
- 이는 공개 메타데이터 793,042 bytes의 읽기 전용 관찰과 실제 실패 로그를 합친 원인 판정이다. 메타데이터 바이너리를 수정하지 않았다.

## 공식 배포본 대조

두 저장소의 정확한 GAV에 대해 JAR·POM·SHA256/SHA1 sidecar를 총 12회 HTTPS 요청, 실제 읽은 응답 본문 2,873 bytes로 비교했다. 네트워크 wire 총량은 별도 측정이다. 두 JAR 모두 261 bytes이며 각각 공식 SHA1과 일치한다. SHA256 sidecar는 모두 404였고, 공식 SHA1과 실제 바이트를 대조했다. 독립 publisher 서명 검증으로 주장하지 않는다.

| 출처 | JAR SHA256 | 상태 |
| --- | --- | --- |
| Maven Central | `e8b4151ae1679f1abe7a14ee371ac9b3c651ae7b63290d1f586bdd0f78face9a` | 공식 원문·SHA1·격리 보존본 일치 |
| Google Maven | `4de4a3d05e1c534c2db9e4588bf34082bb2bd232d8abb9727c430290ce225740` | 공식 원문·SHA1·현재 선택본 일치 |

두 JAR의 압축 해제 항목은 `META-INF/`와 25-byte `META-INF/MANIFEST.MF`뿐이며 각 항목 내용의 SHA256이 동일하다. 클래스나 native 실행 코드가 없다. ZIP timestamp는 Central 2016-04-04, Google 2017-05-15로 다르다. 의미상 같다는 이유로 해시 검사를 생략하지 않았다.

## 검토용 최소 후보 — 적용하지 않음

[후보 XML](transform-api-candidate-verification.xml)은 현재 1,651개 checksum을 모두 보존하고 정확히 이 GAV의 JAR에 Central SHA256 한 개만 `also-trust`로 추가한다. Artifact 1,648개와 component 699개는 그대로이며 checksum은 1,652개, 복수 해시 허용 artifact는 3→4개다.

- 기준 정책 SHA256: `31e43f092629148284b4dbf48ee2e13953bc8b9f9489eedbd744f4654d2a64bd`
- 후보 정책 SHA256: `4d6f7314381b6394cacef7807b06a9647d9f0dcdbe0b4c26ba0a791175c35e10`
- 순수 생성·정적 검증 3건 통과: 정확한 한 개 alternate 추가 및 나머지 모든 pin 보존, 잘못된 공식 SHA 거부, 미검증 checksum 증거 거부.
- 실제 Gradle로 후보 정책을 검증했다고 주장하지 않는다.

## 다음 단계 한 건

후보 검토와 **새 서명 빌드 1회에 대한 명시적 승인 후**, 새 작업 루트의 보존 격리본 Central JAR을 메타데이터가 가리키는 원래 SHA1 경로로 복원한다. 복원 전후 SHA256을 대조하고 Google 변형을 함께 유지한다. 승인된 후보 XML을 적용한 뒤 동일 입력으로 새 빌드 1회를 진행하는 것이 최소 수정이다. 캐시 바이너리 편집, 검증 비활성화, 원본 앱 수정은 필요하지 않다.

현재 실제 서명 빌드 승인은 1/1 소진됐다. 이번 후속 조사에서 Gradle 호출 0, JAR 복원 0, 빌드 정책 적용 0, 비밀 입력 접근 0, 기존 파일 변경 0이다. AAB_READY=false와 출시 NO_GO를 유지한다.

근거: [공개 캐시 참조](transform-api-cache-pointer.json), [공식 원문·체크섬 대조](transform-api-official-origins.json), [실제 빌드 실패](build-assessment.json).
