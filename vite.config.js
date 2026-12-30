import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(async ({ command }) => {
  const useHttp = process.env.VITE_DEV_HTTP === 'true' || process.env.CI === 'true';
  const plugins = [react()];

  if (command === 'serve' && !useHttp) {
    try {
      const mkcert = (await import('vite-plugin-mkcert')).default;
      plugins.push(mkcert());
    } catch {
      // Graceful fallback if mkcert isn't available
    }
  }

  return {
    plugins,
    base: '/',
    assetsInclude: ['**/*.wasm'],
    build: {
      target: 'esnext',
      chunkSizeWarningLimit: 1000,
    },
    server: {
      host: true,
      port: 5173,
      https: !useHttp,
    },
  };
});
