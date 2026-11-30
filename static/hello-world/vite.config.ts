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
  plugins: [react()],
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
