/// <reference types="vite/client" />

// Vite exposes asset imports as URLs. BusinessHub does not currently ship any
// binary assets, but declaring the module shapes keeps TypeScript happy if we
// add a logo or illustration later.
declare module '*.svg' {
  const src: string;
  export default src;
}
