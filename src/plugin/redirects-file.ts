export function buildRedirectsFile(aliases: Record<string, string>): string {
  const entries = Object.entries(aliases);
  if (entries.length === 0) {
    throw new Error('buildRedirectsFile: aliases map is empty — nothing to emit');
  }
  const lines = entries.map(([from, to]) => {
    assertRedirectPath(from, 'alias source');
    assertRedirectPath(to, 'alias target');
    return `${from} ${to} 301`;
  });
  return lines.join('\n') + '\n';
}

function assertRedirectPath(value: string, label: string): void {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`buildRedirectsFile: ${label} must be a non-empty string, got ${JSON.stringify(value)}`);
  }
  if (!value.startsWith('/')) {
    throw new Error(`buildRedirectsFile: ${label} ${JSON.stringify(value)} must start with "/"`);
  }
  if (/\s/.test(value)) {
    throw new Error(
      `buildRedirectsFile: ${label} ${JSON.stringify(value)} contains whitespace — invalid in a _redirects line`,
    );
  }
}
