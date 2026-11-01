# TASK-018 graph 진단

실제 요청은 `:app:bundleDebug` 하나였다. TASK-017 후보에서 offline `--dry-run`과 task action 이전 graph observer를 사용했고 기존 guard는 exit1로 거부했다. 원문 task/edge는 로컬 `artifacts/task-018-debug-aab-01/graph.json`에 기록했다. 키/Android task action 실행 없이 configuration·included plugin 확인을 수행했다.

## 입증한 오탐

`:app:`의 devLocal 관련 task는 **`:app:preDevLocalBuild` 하나뿐**이었다. 실제 DevLocal compile/package/assemble/bundle은 graph에 없었다. 최소 실제 chain:

```text
:app:bundleDebug
 -> :app:signDebugBundle
 -> :app:packageDebugBundle
 -> :app:buildDebugPreBundle
 -> :app:stripDebugDebugSymbols
 -> :app:mergeDebugNativeLibs
 -> :app:buildCMakeDebug[arm64-v8a]
 -> :app:configureCMakeDebug[arm64-v8a]
 -> :app:preDevLocalBuild
 -> :app:preBuild
```

devLocal은 debug에서 initWith/matchingFallbacks를 사용하는 변형이다. 관찰한 graph에서는 Debug CMake configuration이 devLocal pre-build에 연결됐지만 실제 DevLocal 패키징을 요청하지 않았다. AGP 내부의 연결 생성 구현 전체를 추적했다는 주장은 하지 않는다. 이전 guard의 `contains(devlocal)`가 이 공유 pre-build까지 실제 혼합 variant로 판정한 것이 직접 원인이다.

## 최소 수정과 보호

제품 변경은 `android/app/local-fast-development.gradle` 한 곳이다. 예외는 요청 하나가 정확한 `:app:bundleDebug` 또는 `bundleDebug`, graph에 bundleDebug 존재, release 없음, devLocal 이름의 모든 task가 정확히 preDevLocalBuild일 때만 적용한다. 다른 devLocal compile/package/assemble/bundle, 여러 요청·축약 요청·release/Play가 있으면 기존 차단이 유지된다. 민감 flag/Firebase 검사는 예외 밖에서 그대로 실행한다. BundleDevLocal이나 Play gate를 삭제하지 않았다.

집중 시험은 production whenReady closure를 그대로 읽어 GroovyShell에서 **36개 합성 조건**으로 실행했다. 실제 mixed request, minimal graph라도 mixed request, devLocal package/compile, bundleDevLocal/internalPlay/release,10개 auth/AI/billing/transfer/preview flag의 true/invalid 값, Firebase 입력을 거부했다. 순수 관찰 graph와 기존 dev APK는 허용됐다. 별도 JVM이므로 Android plugin/민감 입력을 실행하지 않았다.

Jest 최종4파일22 PASS이며 36개는 그 안의 local Groovy probe 조건 수로 별도 가산하지 않는다. 이 통합 probe는 승인된 Gradle lib/JDK 경로를 환경으로 공급한 실행에서 실제 수행했다. 일반 환경에서 도구가 공급되지 않으면 skip으로 표시하며 가짜 성공으로 처리하지 않는다. 기존 localDevelopment6·wrapper AST5·signing10 회귀를 포함한다.

## 보존 범위와 진단의 부수 변경

이전 APK의 전후 SHA256 `c64b55bb24f6d76fbb0a59b0d3ab2a7b6c1622bd15295b3ce575747c6a543044`,56,415,059 bytes,mtime `2026-11-01T02:20:52.4911862Z`가 모두 같았다. APK 재생성·clean·기존 source/키 접근은 하지 않았다.

그러나 `--dry-run`은 filesystem read-only가 아니었다. Gradle이 기존 `android/build/reports/problems/problems-report.html`을 진단 시각에 갱신한 것을 확인했다(169,527 bytes,03:01:35 UTC). 해당 HTML/cache 전체의 사전 hash를 확보하지 못했으므로 **이전 후보 전체 무변경은 입증하지 못했다**. 기존 APK/원래 raw build 로그의 보존과 구별한다. 자동 복원/삭제하지 않고 이 한계를 공개하며 이전 후보에서 추가 Gradle 실행을 중단했다. 새 빌드에는 새 root만 사용하고 `--no-problems-report`도 지정한다.

graph는 callback 이전 실제 configuration 결과이며 이 부수 변경이 오탐의 증거를 바꾸지는 않는다. 최종 native AAB 성공 여부는 별도 RESULT/VALIDATION으로 제출한다. `SIGNED_PLAY_AAB=false / PLAY_UPLOAD=false / PRODUCTION_GO=false` 유지.
