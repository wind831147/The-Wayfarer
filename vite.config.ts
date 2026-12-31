import { defineConfig } from 'vite'
import { offline } from './scripts/offline.ts'

export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 900 }, // Three.js 本體約 600 kB，屬預期
  plugins: [offline()],
})
