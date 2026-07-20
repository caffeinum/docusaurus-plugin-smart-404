import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { RouteEntry, RouteManifest } from '../types.js';
import { buildRedirectsFile } from './redirects-file.js';

export interface Smart404PluginOptions {
  filename?: string;
  emitRedirectsFile?: boolean;
  aliases?: Record<string, string>;
  exclude?: string[];
}

interface PostBuildProps {
  routesPaths: string[];
  routes?: RouteNode[];
  outDir: string;
  baseUrl: string;
}

interface RouteNode {
  path?: string;
  routes?: RouteNode[];
  props?: Record<string, unknown>;
  context?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

const KNOWN_OPTION_KEYS = new Set(['filename', 'emitRedirectsFile', 'aliases', 'exclude', 'id']);

// Docusaurus routesPaths include the 404 page (baseUrl-prefixed '/404.html');
// it must never be a redirect/suggestion destination
const NOT_FOUND_PAGE = /\/404(\.html)?$/;

export default function smart404Plugin(
  context: unknown,
  options: Smart404PluginOptions = {},
): {
  name: 'docusaurus-plugin-smart-404';
  postBuild(props: unknown): Promise<void>;
} {
  const validated = validateOptions(options);

  return {
    name: 'docusaurus-plugin-smart-404',
    async postBuild(props: unknown): Promise<void> {
      const { routesPaths, routes, outDir, baseUrl } = validatePostBuildProps(props);

      const excludeMatchers = (validated.exclude ?? []).map(globToRegExp);
      const titles = harvestTitles(routes ?? []);

      const manifestRoutes: RouteEntry[] = routesPaths
        .filter(
          (path) =>
            path !== '*' && !NOT_FOUND_PAGE.test(path) && !excludeMatchers.some((re) => re.test(path)),
        )
        .map((path) => {
          const title = titles.get(path) ?? titles.get(stripTrailingSlash(path));
          return title === undefined ? { path } : { path, title };
        });

      const manifest: RouteManifest = { version: 1, baseUrl, routes: manifestRoutes };
      await writeFile(join(outDir, validated.filename ?? 'route-manifest.json'), JSON.stringify(manifest, null, 2));

      if (validated.emitRedirectsFile) {
        // Docusaurus copies static/_redirects into outDir before postBuild —
        // append to a pre-existing file instead of clobbering user-authored rules
        const redirectsPath = join(outDir, '_redirects');
        const existing = await readFile(redirectsPath, 'utf8').catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return '';
          throw error;
        });
        const generated = buildRedirectsFile(validated.aliases!);
        const content =
          existing === ''
            ? generated
            : `${existing.endsWith('\n') ? existing : `${existing}\n`}\n# docusaurus-plugin-smart-404 aliases\n${generated}`;
        await writeFile(redirectsPath, content);
      }
    },
  };
}

function validateOptions(options: Smart404PluginOptions): Smart404PluginOptions {
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    throw new Error(`smart404Plugin: options must be an object, got ${JSON.stringify(options)}`);
  }
  for (const key of Object.keys(options)) {
    if (!KNOWN_OPTION_KEYS.has(key)) {
      throw new Error(
        `smart404Plugin: unknown option "${key}" — supported options are filename, emitRedirectsFile, aliases, exclude`,
      );
    }
  }
  const { filename, emitRedirectsFile, aliases, exclude } = options;
  if (filename !== undefined && (typeof filename !== 'string' || filename.length === 0)) {
    throw new Error(`smart404Plugin: filename must be a non-empty string, got ${JSON.stringify(filename)}`);
  }
  if (filename !== undefined && (filename.includes('/') || filename.includes('\\'))) {
    throw new Error(
      `smart404Plugin: filename ${JSON.stringify(filename)} must be a bare filename without path separators`,
    );
  }
  if (emitRedirectsFile !== undefined && typeof emitRedirectsFile !== 'boolean') {
    throw new Error(
      `smart404Plugin: emitRedirectsFile must be a boolean, got ${JSON.stringify(emitRedirectsFile)}`,
    );
  }
  if (aliases !== undefined) {
    if (typeof aliases !== 'object' || aliases === null || Array.isArray(aliases)) {
      throw new Error(`smart404Plugin: aliases must be a Record<string, string>, got ${JSON.stringify(aliases)}`);
    }
    for (const [from, to] of Object.entries(aliases)) {
      if (typeof to !== 'string') {
        throw new Error(
          `smart404Plugin: aliases[${JSON.stringify(from)}] must be a string, got ${JSON.stringify(to)}`,
        );
      }
    }
  }
  if (exclude !== undefined) {
    if (!Array.isArray(exclude) || exclude.some((g) => typeof g !== 'string' || g.length === 0)) {
      throw new Error(
        `smart404Plugin: exclude must be an array of non-empty glob strings, got ${JSON.stringify(exclude)}`,
      );
    }
  }
  if (emitRedirectsFile && (aliases === undefined || Object.keys(aliases).length === 0)) {
    throw new Error(
      'smart404Plugin: emitRedirectsFile is true but aliases is empty — provide an aliases map or disable emitRedirectsFile',
    );
  }
  return options;
}

function validatePostBuildProps(props: unknown): PostBuildProps {
  if (typeof props !== 'object' || props === null) {
    throw new Error(`smart404Plugin postBuild: props must be an object, got ${JSON.stringify(props)}`);
  }
  const p = props as Record<string, unknown>;
  if (!Array.isArray(p.routesPaths) || p.routesPaths.some((r) => typeof r !== 'string')) {
    throw new Error('smart404Plugin postBuild: props.routesPaths must be an array of strings');
  }
  if (typeof p.outDir !== 'string' || p.outDir.length === 0) {
    throw new Error(`smart404Plugin postBuild: props.outDir must be a non-empty string, got ${JSON.stringify(p.outDir)}`);
  }
  if (typeof p.baseUrl !== 'string') {
    throw new Error(`smart404Plugin postBuild: props.baseUrl must be a string, got ${JSON.stringify(p.baseUrl)}`);
  }
  if (p.routes !== undefined && !Array.isArray(p.routes)) {
    throw new Error('smart404Plugin postBuild: props.routes must be an array when present');
  }
  return {
    routesPaths: p.routesPaths as string[],
    routes: p.routes as RouteNode[] | undefined,
    outDir: p.outDir,
    baseUrl: p.baseUrl,
  };
}

function harvestTitles(routes: RouteNode[]): Map<string, string> {
  const titles = new Map<string, string>();
  const walk = (nodes: RouteNode[]): void => {
    for (const node of nodes) {
      if (typeof node?.path === 'string') {
        const title = extractTitle(node);
        if (title !== undefined && !titles.has(node.path)) titles.set(node.path, title);
      }
      if (Array.isArray(node?.routes)) walk(node.routes);
    }
  };
  walk(routes);
  return titles;
}

function extractTitle(node: RouteNode): string | undefined {
  const candidates = [
    node.props?.['title'],
    node.metadata?.['title'],
    (node.context?.['data'] as Record<string, unknown> | undefined)?.['title'],
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.length > 0) return candidate;
  }
  return undefined;
}

function stripTrailingSlash(path: string): string {
  return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
}

function globToRegExp(glob: string): RegExp {
  const escaped = glob
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '\u0000')
    .replace(/\*/g, '[^/]*')
    .replace(/\u0000/g, '.*')
    .replace(/\?/g, '[^/]');
  return new RegExp(`^${escaped}$`);
}
