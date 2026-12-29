/** Keep aligned with app.json and android/app/build.gradle for release artifacts. */
export const APP_VERSION = '1.1.48';
export const ANDROID_VERSION_CODE = 128;

export interface AppBuildInfo { version: string; buildNumber: number; source: 'native' | 'source' }
export function resolveAppBuildInfo(native: unknown): AppBuildInfo {
  const value = native as { versionName?: unknown; versionCode?: unknown } | null;
  if (typeof value?.versionName === 'string' && value.versionName.length > 0 && value.versionName.length <= 128
      && !/[\x00-\x1f\x7f]/.test(value.versionName) && Number.isSafeInteger(value.versionCode) && (value.versionCode as number) > 0)
    return { version: value.versionName, buildNumber: value.versionCode as number, source: 'native' };
  return { version: APP_VERSION, buildNumber: ANDROID_VERSION_CODE, source: 'source' };
}
/** Compact installed version and build; keep legacy canary metadata readable. */
export function formatAppBuildInfo(info: AppBuildInfo): string {
  return `${info.version.split('-')[0]} · 빌드 ${info.buildNumber}`;
}
/** Prefer the installed package to JS metadata, including after a JS update. */
export function getAppBuildInfo(): AppBuildInfo {
  try {
    const {getNativeBuildInfo}=require('./platformBuildInfo') as typeof import('./platformBuildInfo');
    return resolveAppBuildInfo(getNativeBuildInfo() ?? require('react-native').NativeModules?.AppBuildInfo);
  }
  catch { return resolveAppBuildInfo(null); }
}
