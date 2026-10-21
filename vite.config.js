import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(async ({ command }) => {
  const plugins = [react()];
  if (command === 'serve') {
    try {
      const mkcert = (await import('vite-plugin-mkcert')).default;
      plugins.push(mkcert());
    } catch {
      // Graceful fallback if mkcert isn't available
    }
  }

  return {
    plugins,
    base: process.env.VERCEL ? '/' : '/ummah-sync/',
    server: {
      host: true,   // Listen on 0.0.0.0 so mobile devices on the same WiFi can connect
      port: 5173,
      https: true,  // Enable HTTPS — required for getUserMedia on mobile browsers
    },
  };
});
