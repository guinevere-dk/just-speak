/**
 * benchmarkEnv.ts
 * Node.js 벤치마크 및 로컬 AI 개발 도구 전용 환경변수/자격증명 로더 (v1.0)
 * 
 * 중요 규칙:
 * 1. 본 모듈은 Node.js 벤치마크/도구(CLI/Runner/Scripts) 전용입니다.
 * 2. React Native / Expo 클라이언트 애플리케이션 번들에 포함되어서는 안 됩니다.
 * 3. EXPO_PUBLIC_* 변수는 절대 사용하지 않습니다.
 * 4. 이미 Shell 환경변수에 설정된 값이 .env.local 값보다 우선합니다 (override: false).
 * 5. API 키의 실제 값(또는 마스킹된 문자열)은 로그나 콘솔에 절대 출력하지 않습니다.
 * 6. 키 존재 여부만 boolean (OPENAI_API_KEY_AVAILABLE=true/false) 형태로 노출합니다.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

export interface BenchmarkCredentialsStatus {
  readonly openai_api_key_available: boolean;
  readonly anthropic_api_key_available: boolean;
  readonly deepseek_api_key_available: boolean;
  readonly mistral_api_key_available: boolean;
  readonly groq_api_key_available: boolean;
  readonly dashscope_api_key_available: boolean;
  readonly loaded_from_file: boolean;
  readonly env_local_path: string | null;
}

/**
 * 벤치마크 실행용 환경변수 로드 (.env.local 우선, 기존 process.env 덮어쓰지 않음)
 */
export function loadBenchmarkEnv(customProjectRoot?: string): BenchmarkCredentialsStatus {
  const projectRoot = customProjectRoot || process.cwd();
  const envLocalPath = path.join(projectRoot, '.env.local');
  const envPath = path.join(projectRoot, '.env');

  let loadedFromFile = false;
  let resolvedEnvLocalPath: string | null = null;

  // 1. .env.local 로드 (override: false -> shell env 우선)
  if (fs.existsSync(envLocalPath)) {
    dotenv.config({ path: envLocalPath, override: false, quiet: true } as any);
    loadedFromFile = true;
    resolvedEnvLocalPath = envLocalPath;
  }

  // 2. .env 로드 (override: false -> 기존 로드된 값 및 shell env 보존)
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false, quiet: true } as any);
    loadedFromFile = true;
  }

  return getBenchmarkCredentialsStatus(resolvedEnvLocalPath, loadedFromFile);
}

/**
 * API 키 실제 값을 노출하지 않고 가용성(boolean)만 안전하게 조회
 */
export function getBenchmarkCredentialsStatus(
  envLocalPath: string | null = null,
  loadedFromFile: boolean = false
): BenchmarkCredentialsStatus {
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  const deepseekKey = process.env.DEEPSEEK_API_KEY?.trim();
  const mistralKey = process.env.MISTRAL_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const dashscopeKey = (process.env.DASHSCOPE_API_KEY || process.env.ALIBABA_API_KEY)?.trim();

  return {
    openai_api_key_available: Boolean(openaiKey && openaiKey.length > 0),
    anthropic_api_key_available: Boolean(anthropicKey && anthropicKey.length > 0),
    deepseek_api_key_available: Boolean(deepseekKey && deepseekKey.length > 0),
    mistral_api_key_available: Boolean(mistralKey && mistralKey.length > 0),
    groq_api_key_available: Boolean(groqKey && groqKey.length > 0),
    dashscope_api_key_available: Boolean(dashscopeKey && dashscopeKey.length > 0),
    loaded_from_file: loadedFromFile,
    env_local_path: envLocalPath,
  };
}

/**
 * 실제 Inference API 호출 시에만 사용하는 내부 자격증명 조회자 (로그 출력 절대 금지)
 */
export function getBenchmarkApiKey(provider: 'openai' | 'anthropic' | 'deepseek' | 'mistral' | 'groq' | 'alibaba'): string | undefined {
  if (provider === 'openai') {
    const key = process.env.OPENAI_API_KEY?.trim();
    return key && key.length > 0 ? key : undefined;
  }
  if (provider === 'anthropic') {
    const key = process.env.ANTHROPIC_API_KEY?.trim();
    return key && key.length > 0 ? key : undefined;
  }
  if (provider === 'deepseek') {
    const key = process.env.DEEPSEEK_API_KEY?.trim();
    return key && key.length > 0 ? key : undefined;
  }
  if (provider === 'mistral') {
    const key = process.env.MISTRAL_API_KEY?.trim();
    return key && key.length > 0 ? key : undefined;
  }
  if (provider === 'groq') {
    const key = process.env.GROQ_API_KEY?.trim();
    return key && key.length > 0 ? key : undefined;
  }
  if (provider === 'alibaba') {
    const key = (process.env.DASHSCOPE_API_KEY || process.env.ALIBABA_API_KEY)?.trim();
    return key && key.length > 0 ? key : undefined;
  }
  return undefined;
}
