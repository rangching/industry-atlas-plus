import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  base: '/industry-atlas-plus/',
  plugins: [react()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  server: { port: 5274, strictPort: true },
  preview: { port: 5275, strictPort: true },
})
