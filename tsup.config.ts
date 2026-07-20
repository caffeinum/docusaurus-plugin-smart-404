import { defineConfig } from 'tsup';

export default defineConfig({
  entry: [
    'src/plugin/index.ts',
    'src/matcher/index.ts',
    'src/edge/handler.ts',
    'src/edge/adapters/vercel.ts',
    'src/edge/adapters/cloudflare.ts',
    'src/edge/adapters/netlify.ts',
  ],
  format: ['cjs', 'esm'],
  dts: true,
  clean: true,
  outDir: 'dist',
});
