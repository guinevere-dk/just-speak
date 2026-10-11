import * as path from 'path';
import { isStrictDescendant } from './tempPath';

test.each([
  ['POSIX', path.posix, '/tmp', '/tmp/test-fixture', '/tmp-other/test-fixture', '/tmp/../private'],
  ['Windows', path.win32, 'C:\\Temp', 'C:\\Temp\\test-fixture', 'C:\\Temp-other\\test-fixture', 'C:\\Temp\\..\\private'],
] as const)('%s temp cleanup preserves the strict descendant boundary', (_name, paths, root, child, sibling, outside) => {
  expect(isStrictDescendant(root,child,paths)).toBe(true);
  expect(isStrictDescendant(root,root,paths)).toBe(false);
  expect(isStrictDescendant(root,sibling,paths)).toBe(false);
  expect(isStrictDescendant(root,outside,paths)).toBe(false);
  if (paths === path.win32) expect(isStrictDescendant(root,'D:\\Temp\\test-fixture',paths)).toBe(false);
});
