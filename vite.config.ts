import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Relative base so the build works from any folder, including GitHub Pages.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  // The rules tests need the Firestore emulator: npm run test:rules
  test: { include: [process.env.RULES ? 'tests/rules/*.test.ts' : 'tests/*.test.ts'] },
})
