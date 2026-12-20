import { createHash } from 'node:crypto'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * Adds a Content-Security-Policy to the built page: the browser then runs only
 * the app's own scripts and the inline theme script in index.html (by its
 * hash), and talks only to this site and the API. If an attacker ever got
 * text onto a page, it could not load or run a script that reads the sign-in
 * token. Not in development, where Vite injects scripts of its own.
 *
 * A <meta> tag cannot forbid framing: the web server sends that header too
 * (README: Before going live).
 */
function contentSecurityPolicy(apiUrl: string): Plugin {
  return {
    name: 'carebridge-csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
          // A browser reads \r\n as \n before it checks the hash.
          ([, code]) => `'sha256-${createHash('sha256').update(code.replace(/\r\n?/g, '\n')).digest('base64')}'`,
        )
        const api = apiUrl.startsWith('/') ? '' : ` ${new URL(apiUrl).origin}`
        const policy = [
          "default-src 'self'",
          `script-src 'self' ${inline.join(' ')}`.trim(),
          "style-src 'self'",
          `img-src 'self' data: blob:${api}`,
          `connect-src 'self'${api}`,
          "font-src 'self'",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'self'",
        ].join('; ')
        return html.replace(
          '<meta charset="UTF-8" />',
          `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
        )
      },
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    plugins: [
      react(),
      tailwindcss(),
      contentSecurityPolicy(env.VITE_API_URL ?? 'http://localhost:8000/api/v1'),
    ],
    server: { port: 5173 },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/tests/setup.ts'],
      // Above the 5 s that findBy may wait (setup.ts): form tests type a lot, slowly on a busy machine.
      testTimeout: 20_000,
      env: { VITE_API_URL: 'http://api.test/api/v1' },
    },
  }
})
