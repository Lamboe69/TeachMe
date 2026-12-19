import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

/** Same rules as `readBool` in src/app/config.ts: unset/empty -> true. */
function demoModeFrom(value: string | undefined): boolean {
  if (value === undefined || value.trim() === '') return true
  return value.trim().toLowerCase() === 'true' || value.trim() === '1'
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  define: {
    // Build-time literal so live builds tree-shake the demo services.
    __DEMO_MODE__: JSON.stringify(demoModeFrom(loadEnv(mode, process.cwd(), 'VITE_').VITE_DEMO_MODE)),
  },
  base: process.env.GITHUB_PAGES === 'true' ? '/TeachMe/' : '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    // Spring Boot dev server usually runs on 8080; VITE_API_BASE_URL points there.
  },
}))
