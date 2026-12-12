import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// base './' keeps assets and data paths relative, so the same build works on
// GitHub Pages (/<repo>/), on a local preview and behind any other path.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'dist', chunkSizeWarningLimit: 1500 },
  test: { environment: 'jsdom', globals: true, setupFiles: ['src/test/setup.ts'], include: ['src/**/*.test.{ts,tsx}'] },
})
