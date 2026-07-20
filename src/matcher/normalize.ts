const STRIPPABLE_EXTENSION = /\.(md|mdx|html)$/;

function decodePath(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch (error) {
    // malformed percent-encoding from the wild is expected 404 input: treat literally
    if (error instanceof URIError) return path;
    throw error;
  }
}

export function normalizePath(path: string): string {
  let p = decodePath(path).toLowerCase();
  p = p.replace(/\/{2,}/g, '/');
  if (!p.startsWith('/')) p = `/${p}`;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  p = p.replace(STRIPPABLE_EXTENSION, '');
  if (p.endsWith('/index')) p = p.slice(0, -'/index'.length);
  return p === '' ? '/' : p;
}

export const normalize = normalizePath;
