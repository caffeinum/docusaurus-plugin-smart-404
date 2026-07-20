export interface Smart404PluginOptions {
  filename?: string;
  emitRedirectsFile?: boolean;
  aliases?: Record<string, string>;
  exclude?: string[];
}

export default function smart404Plugin(context: unknown, options?: Smart404PluginOptions): {
  name: 'docusaurus-plugin-smart-404';
  postBuild(props: unknown): Promise<void>;
} {
  throw new Error('not implemented');
}
