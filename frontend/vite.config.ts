import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages: HashRouter handles deep links. The API base is baked in at build
// time via VITE_API_URL (or defaulted for local development).
export default defineConfig({
  // Relative asset paths so the bundle works at a GitHub Pages project path.
  base: './',
  plugins: [react()],
  // VITE_API_URL is read via import.meta.env in src/lib/api.ts and baked into
  // the bundle at build time (default: http://localhost:8000).
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
