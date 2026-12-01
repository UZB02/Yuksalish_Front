import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

// Ota-ona ilovasi: service worker YO'Q. API bir origin (/api/v1/parent*, /api/v1/parent-auth*).
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'vue-i18n': 'vue-i18n/dist/vue-i18n.runtime.esm-bundler.js',
    },
  },
  define: {
    __VUE_I18N_FULL_INSTALL__: false,
    __VUE_I18N_LEGACY_API__: false,
    __INTLIFY_PROD_DEVTOOLS__: false,
  },
  server: {
    port: 5176,
    strictPort: true,
    proxy: {
      '/api': {
        target: process.env.PARENT_API_PROXY || 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
  build: { target: 'es2020', sourcemap: false },
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['src/**/*.{test,spec}.ts', 'scripts/**/*.test.ts'],
  },
})
