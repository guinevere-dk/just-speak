/** Strict native debug opt-in. JS/env/config strings cannot activate ownership or Google. */
export function resolveAccountDevelopmentFlags(native: unknown) {
  const value = native && typeof native === 'object' ? native as Record<string, unknown> : {};
  const vaultEnabled = value.isDebugBuild === true && value.developmentAccountVaultEnabled === true;
  return { vaultEnabled, googleEnabled: vaultEnabled && value.developmentGoogleAuthEnabled === true,
    canaryEnabled:vaultEnabled&&value.developmentAccountCanaryEnabled===true };
}
export function getAccountDevelopmentFlags() {
  const rn = require('react-native') as typeof import('react-native');
  return resolveAccountDevelopmentFlags(rn.Platform.OS === 'android' ? rn.NativeModules?.AppBuildInfo : null);
}
