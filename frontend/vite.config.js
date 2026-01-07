import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// During development, API calls to /api are forwarded to the FastAPI backend.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': process.env.FITTRACK_API ?? 'http://127.0.0.1:8000',
    },
  },
});
