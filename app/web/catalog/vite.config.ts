import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api/catalog': 'http://localhost:8001' } },
  test: { environment: 'jsdom', setupFiles: './src/test-setup.ts' },
})
