const { defineConfig } = require('vite');

// Separate Perfect Seal web3 build. The root vite.config.js remains the
// self-contained Remix/paper-table artifact and is intentionally untouched.
module.exports = defineConfig({
  root: 'web3',
  publicDir: 'public',
  build: {
    outDir: '../dist-web3',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: true,
    chunkSizeWarningLimit: 7000,
  },
  server: {
    port: 5199,
    strictPort: true,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  preview: {
    port: 4199,
    strictPort: true,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
});
