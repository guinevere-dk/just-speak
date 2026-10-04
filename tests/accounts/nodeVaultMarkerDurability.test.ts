import fs = require('fs');
import { tmpdir } from 'os';
import { join } from 'path';
import { NodeVaultMarker } from '../../src/accounts/nodeVaultStorage';

let root: string;
beforeEach(() => { root = fs.mkdtempSync(join(tmpdir(), 'verory-marker-durability-')); });
afterEach(() => { jest.restoreAllMocks(); fs.rmSync(root, { recursive: true, force: true }); });

test('regular-file sync failure is never reported as durable marker success', async () => {
  const marker = new NodeVaultMarker(join(root, 'marker.json'));
  jest.spyOn(fs, 'fsyncSync').mockImplementation(() => { throw Error('SYNTHETIC_FILE_SYNC_FAILURE'); });
  await expect(marker.writeOnce('synthetic-install')).rejects.toThrow('SYNTHETIC_FILE_SYNC_FAILURE');
});

test('directory sync failure propagates after actual file sync; exclusive marker is retained', async () => {
  const marker = new NodeVaultMarker(join(root, 'marker.json'));
  const actualSync = fs.fsyncSync;
  const types: string[] = [];
  jest.spyOn(fs, 'fsyncSync').mockImplementation(fd => {
    if (fs.fstatSync(fd).isDirectory()) {
      types.push('directory'); throw Error('SYNTHETIC_DIRECTORY_SYNC_FAILURE');
    }
    types.push('file'); actualSync(fd);
  });
  await expect(marker.writeOnce('synthetic-install')).rejects.toThrow('SYNTHETIC_DIRECTORY_SYNC_FAILURE');
  expect(types).toEqual(['file', 'directory']);
  expect(await marker.read()).toBe('synthetic-install');
  await expect(marker.writeOnce('replacement')).rejects.toMatchObject({ code: 'EEXIST' });
});

test('unmocked adapter preserves the platform durability gate', async () => {
  const marker = new NodeVaultMarker(join(root, 'marker.json'));
  if (process.platform === 'win32') {
    await expect(marker.writeOnce('synthetic-install')).rejects.toMatchObject({ code: 'EPERM' });
  } else {
    await expect(marker.writeOnce('synthetic-install')).resolves.toBeUndefined();
    expect(await marker.read()).toBe('synthetic-install');
  }
});
