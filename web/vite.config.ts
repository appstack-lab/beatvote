import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

// The license and its additional terms (NOTICE) go with every build: the Android and desktop apps serve web/dist.
const legalFiles: Plugin = {
  name: 'legal-files',
  generateBundle() {
    for (const name of ['LICENSE', 'NOTICE']) {
      this.emitFile({ type: 'asset', fileName: `${name}.txt`, source: readFileSync(new URL(`../${name}`, import.meta.url)) });
    }
  },
};

// host: true so guests on the same Wi-Fi can open the page by LAN IP.
export default defineConfig({
  plugins: [react(), legalFiles],
  server: {
    host: true,
    port: 5173,
    // xfwd: the server tells the host page from guests by X-Forwarded-For (see server/src/hostDevice.ts).
    proxy: { '/api': { target: `http://127.0.0.1:${process.env.PORT ?? 3100}`, ws: true, xfwd: true } },
  },
});
