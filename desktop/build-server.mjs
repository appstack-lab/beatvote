// Bundles the Fastify server into a single self-contained ESM file (server.mjs)
// that the packaged desktop app runs with plain Node — no tsx, no node_modules
// needed at runtime.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url)); // …/desktop

await build({
  entryPoints: [join(here, '..', 'server', 'src', 'index.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  logLevel: 'info',
  outfile: join(here, 'server.mjs'),
  // @fastify/websocket is CJS and calls require('node:*'). In ESM output
  // esbuild's require shim cannot resolve those, so we provide a real require
  // (backed by the bundle's own location) before any of the bundled code runs.
  banner: {
    js: `import { createRequire as __beatvoteCr } from 'node:module';\nconst require = __beatvoteCr(import.meta.url);`,
  },
});
