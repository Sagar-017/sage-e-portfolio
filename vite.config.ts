import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In `npm run dev`, forward /api to the gateway (default: the Pi). In production Caddy does this.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': process.env.GATEWAY_URL ?? 'http://godserver.local:8000' },
  },
});
