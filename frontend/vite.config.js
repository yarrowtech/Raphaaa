import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ command, mode }) => {
  const isDev = command === 'serve';
  const backend = loadEnv(mode, process.cwd(), 'VITE_').VITE_BACKEND_URL || 'http://localhost:9000';
  const toBackend = {
    target: backend,
    changeOrigin: true,
    // The browser sees one origin, so the backend's CORS list doesn't apply here.
    configure: (proxy) => proxy.on('proxyReq', (req) => req.removeHeader('origin')),
  };

  return {
    plugins: [
      react(),
      tailwindcss(),
    ],
    define: {
      __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString()),
      // In development the site calls its own address and Vite forwards to the
      // backend. On a phone, "localhost" would mean the phone itself.
      ...(isDev && { 'import.meta.env.VITE_BACKEND_URL': JSON.stringify('') }),
    },
    base: '/',
    server: {
      host: true, // also listen on the Wi-Fi/LAN address, for previewing on phones
      proxy: { '/api': toBackend, '/uploads': toBackend },
    },
    build: {
      outDir: 'dist',
    },
  };
});
