import fs from 'node:fs';
import path from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

const baseAppJson = require('./app.json') as { expo: ExpoConfig };

export default ({ config }: ConfigContext): ExpoConfig => {
  const base = baseAppJson.expo;
  const androidVersionCode = base.android?.versionCode ?? 1;
  const iosBuildNumber = String(Math.max(androidVersionCode, 130));
  const googleServicesPath =
    process.env.GOOGLE_SERVICE_INFO_PLIST ||
    path.resolve(__dirname, 'GoogleService-Info.plist');
  const hasGoogleServices = fs.existsSync(googleServicesPath);
  const easProjectId =
    process.env.EAS_PROJECT_ID?.trim() || '19bf71b2-fbb6-45c4-a664-796167d85508';

  const existingPlugins = Array.isArray(base.plugins) ? [...base.plugins] : [];
  const filteredPlugins = existingPlugins.filter(plugin => {
    const name = Array.isArray(plugin) ? plugin[0] : plugin;
    return name !== 'expo-build-properties' && name !== './plugins/withVeroryIos';
  });

  return {
    ...config,
    ...base,
    ios: {
      ...base.ios,
      bundleIdentifier: 'com.maeilopic.app',
      buildNumber: iosBuildNumber,
      supportsTablet: false,
      usesAppleSignIn: true,
      icon: './assets/ios-icon.png',
      infoPlist: {
        ...(base.ios?.infoPlist ?? {}),
        ITSAppUsesNonExemptEncryption: false,
      },
      ...(hasGoogleServices ? { googleServicesFile: googleServicesPath } : {}),
    },
    plugins: [
      ...filteredPlugins,
      [
        'expo-build-properties',
        {
          ios: {
            // Expo SDK 57 podspecs require iOS 16.4 as the minimum deployment target.
            deploymentTarget: '16.4',
            useFrameworks: 'static',
          },
        },
      ],
      './plugins/withVeroryIos',
    ],
    ...(easProjectId
      ? {
          extra: {
            ...(config.extra ?? {}),
            ...(base.extra ?? {}),
            eas: {
              ...((base.extra as { eas?: Record<string, unknown> } | undefined)?.eas ?? {}),
              projectId: easProjectId,
            },
          },
        }
      : {}),
  };
};
