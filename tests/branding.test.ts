import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { APP_VERSION, ANDROID_VERSION_CODE } from '../src/config/appVersion';
import {
  BRAND_NAME,
  BRAND_PHILOSOPHY,
  BRAND_PRIMARY_TAGLINE,
  BRAND_SECONDARY_COPY,
} from '../src/config/brand';

const root = join(__dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap(name => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : [path];
  });
}

test('canonical VERORY identity and copy are fixed', () => {
  expect(BRAND_NAME).toBe('VERORY');
  expect(BRAND_PRIMARY_TAGLINE).toBe('Build your speaking repertoire.');
  expect(BRAND_PHILOSOPHY).toBe('Don’t memorize answers. Build your repertoire.');
  expect(BRAND_SECONDARY_COPY).toBe('Charge your repertoire.');
});

test('launcher, Expo config, canonical UI, disclosure, and invitation use VERORY', () => {
  const app = JSON.parse(read('app.json')).expo;
  expect(app.name).toBe('VERORY');
  expect(app.version).toBe(APP_VERSION);
  expect(app.android.package).toBe('com.justspeak.app');
  expect(read('android/app/src/main/res/values/strings.xml')).toContain('<string name="app_name">VERORY</string>');
  for (const path of [
    'src/features/home/HomeScreen.tsx',
    'src/features/story/InitialStoryScreen.tsx',
    'src/features/settings/SettingsScreen.tsx',
    'src/config/aiDataDisclosure.ts',
  ]) expect(read(path)).toContain('BRAND_NAME');
  expect(read('src/server/gatewayServer.ts')).toContain('<title>VERORY 베타 초대</title>');
});

test('current source contains no retired Korean brand while technical identity stays unchanged', () => {
  for (const path of sourceFiles(join(root, 'src')).filter(path => /\.(ts|tsx)$/.test(path))) {
    expect(readFileSync(path, 'utf8')).not.toContain('그냥 말해');
  }
  const gradle = read('android/app/build.gradle');
  expect(gradle).toContain("applicationId 'com.justspeak.app'");
  expect(gradle).toContain(`versionCode ${ANDROID_VERSION_CODE}`);
  expect(gradle).toContain(`versionName "${APP_VERSION}"`);
});
