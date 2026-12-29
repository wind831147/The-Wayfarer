import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 900 }, // Three.js 本體約 600 kB，屬預期
})
