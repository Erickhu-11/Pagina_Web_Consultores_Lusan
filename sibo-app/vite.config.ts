import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // El portal se sirve desde https://<dominio>/sibo/
  base: '/sibo/',
  build: { outDir: '../public/sibo', emptyOutDir: true },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    host: true,
    port: 5173,
    // En desarrollo, /api se reenvía al servidor PHP local (php -S localhost:8000 ...)
    proxy: { '/api': 'http://localhost:8000' },
  },
})
