import * as path from 'path';

/** Strict containment, portable across POSIX and Windows; rejects the parent itself and sibling prefixes. */
export function isStrictDescendant(parent: string, candidate: string, paths = path): boolean {
  const relative = paths.relative(paths.resolve(parent), paths.resolve(candidate));
  return relative !== '' && relative !== '..' && !relative.startsWith('..' + paths.sep) && !paths.isAbsolute(relative);
}
