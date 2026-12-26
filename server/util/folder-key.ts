import path from 'node:path';

/** Keys for comparisons and caches only. On Linux, both case and literal backslashes name distinct folders. */
export function folderKey(dir: string): string {
  const resolved = path.resolve(dir);
  return process.platform === 'linux' ? resolved : resolved.toLowerCase();
}
