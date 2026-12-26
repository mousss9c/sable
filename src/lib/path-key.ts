// A browser or phone can be on a different OS from the bridge that owns the files.
let linux = false;

export function setPathPlatform(platform: string) {
  linux = platform === 'linux';
}

export function displayPath(p: string): string {
  return (linux ? p : p.replace(/\\/g, '/')).replace(/\/+$/, '');
}

export function pathKey(p = ''): string {
  const clean = displayPath(p);
  return linux ? clean || (p.startsWith('/') ? '/' : '') : clean.toLowerCase();
}
