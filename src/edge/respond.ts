import type { MatchDecision } from '../types.js';

const AI_USER_AGENT = /claude|gpt|openai|perplexity|bot/i;

type SuggestCandidates = Extract<MatchDecision, { kind: 'suggest' }>['candidates'];

function prefersMarkdown(request: Request): boolean {
  const accept = request.headers.get('accept') ?? '';
  if (accept.toLowerCase().includes('text/markdown')) return true;
  const userAgent = request.headers.get('user-agent') ?? '';
  return AI_USER_AGENT.test(userAgent);
}

function displayPath(pathname: string): string {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function markdownBody(requested: string, candidates: SuggestCandidates): string {
  const lines = candidates.map((candidate) => {
    const label = candidate.title ?? candidate.path;
    return `- [${label}](${encodeURI(candidate.path)})`;
  });
  return [
    '# Page not found',
    '',
    `The requested path \`${requested.replaceAll('`', '')}\` does not exist on this site.`,
    '',
    'Closest existing pages:',
    '',
    ...lines,
    '',
  ].join('\n');
}

function htmlBody(requested: string, candidates: SuggestCandidates): string {
  const items = candidates
    .map((candidate) => {
      const label = escapeHtml(candidate.title ?? candidate.path);
      return `      <li><a href="${escapeHtml(candidate.path)}">${label}</a></li>`;
    })
    .join('\n');
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Page not found</title>
  </head>
  <body>
    <main>
      <h1>Page not found</h1>
      <p><code>${escapeHtml(requested)}</code> does not exist on this site.</p>
      <p>Closest existing pages:</p>
      <ul>
${items}
      </ul>
    </main>
  </body>
</html>
`;
}

/**
 * Turn a match decision into an HTTP response.
 * redirect => 30x with Location; suggest => negotiated 404 body; pass => null.
 */
export function respond(request: Request, decision: MatchDecision): Response | null {
  switch (decision.kind) {
    case 'pass':
      return null;
    case 'redirect':
      // encodeURI: header values are ByteStrings — raw unicode route paths would
      // throw (or mojibake); also carry the request's query string through
      return new Response(null, {
        status: decision.status,
        headers: { location: encodeURI(decision.to) + new URL(request.url).search },
      });
    case 'suggest': {
      if (decision.candidates.length === 0) {
        throw new Error('smart-404: suggest decision with zero candidates — matcher contract violated');
      }
      const requested = displayPath(new URL(request.url).pathname);
      if (prefersMarkdown(request)) {
        return new Response(markdownBody(requested, decision.candidates), {
          status: 404,
          headers: {
            'content-type': 'text/markdown; charset=utf-8',
            vary: 'Accept, User-Agent',
          },
        });
      }
      return new Response(htmlBody(requested, decision.candidates), {
        status: 404,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          vary: 'Accept, User-Agent',
        },
      });
    }
  }
}
