import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * BusinessHub frontend build.
 *
 * Forge serves Custom UI apps from a static resource directory. The manifest
 * declares `static/hello-world/build` as the resource path, so Vite writes its
 * production output there. `base: './'` is essential: the app is served from a
 * nested Forge CDN path inside an iframe, so absolute `/assets/...` URLs would
 * resolve against the Jira host and 404.
 */
export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'preload-forge-bridge',
      apply: 'build',
      transformIndexHtml(_html, { bundle }) {
        // The first workspace read needs Bridge. Fetch its hashed chunk alongside
        // the entry script, but let the existing iframe check decide when to run
        // it. Preloading does not invoke a resolver or cache any workspace data.
        for (const file of Object.values(bundle ?? {})) {
          if (file.type === 'chunk' && file.isDynamicEntry &&
              file.moduleIds.some((id) => id.endsWith('/@forge/bridge/out/index.js'))) {
            return [{
              tag: 'link',
              attrs: { rel: 'modulepreload', crossorigin: '', href: `./${file.fileName}` },
              injectTo: 'head-prepend',
            }];
          }
        }
      },
    },
  ],
  build: {
    outDir: 'build',
    emptyOutDir: true,
    sourcemap: false,
    // Forge apps are served from a CDN; a single app bundle is fine for this
    // scale and avoids waterfall requests inside the iframe.
    chunkSizeWarningLimit: 1800,
  },
  server: {
    port: 3000,
    open: false,
  },
});
