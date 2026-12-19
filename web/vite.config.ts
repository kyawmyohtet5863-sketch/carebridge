import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173 },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/tests/setup.ts'],
    // Above the 5 s that findBy may wait (setup.ts): form tests type a lot, slowly on a busy machine.
    testTimeout: 20_000,
    env: { VITE_API_URL: 'http://api.test/api/v1' },
  },
})
