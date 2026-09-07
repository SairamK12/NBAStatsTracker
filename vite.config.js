import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Python nba_api backend — primary data source
      '/api': {
        target: 'http://localhost:5062',
        changeOrigin: true,
      },
      // stats.nba.com fallback proxy (kept for any direct stat calls)
      '/nba': {
        target: 'https://stats.nba.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/nba/, ''),
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            proxyReq.setHeader('Referer', 'https://www.nba.com/');
            proxyReq.setHeader('Origin', 'https://www.nba.com');
            proxyReq.setHeader('x-nba-stats-origin', 'stats');
            proxyReq.setHeader('x-nba-stats-token', 'true');
            proxyReq.setHeader('Accept', 'application/json, text/plain, */*');
            proxyReq.setHeader('Accept-Language', 'en-US,en;q=0.9');
            proxyReq.setHeader(
              'User-Agent',
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            );
          });
        },
      },
    },
  },
});
