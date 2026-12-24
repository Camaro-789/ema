import path from 'path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { legacyBundlePlugin } from './vite-legacy-plugin.ts'

/**
 * Modo Islas (Strangler Fig):
 * Genera un bundle determinístico (islands.js + islands.css) en ui/dist/
 * que se monta dentro de frontend/index.html sin colisionar con el sistema actual.
 */
export default defineConfig({
  base: '/ui-islands/',
  plugins: [
    react(),
    tailwindcss(),
    legacyBundlePlugin(path.resolve(import.meta.dirname, '..')),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    cssCodeSplit: false,
    rollupOptions: {
      preserveEntrySignatures: "exports-only",
      input: {
        islands: path.resolve(import.meta.dirname, 'src/islands-entry.tsx'),
      },
      output: {
        entryFileNames: 'islands.js',
        chunkFileNames: 'chunks/[name].js',
        manualChunks(id: string) {
          if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) {
            return 'vendor-react'
          }
          if (id.includes('node_modules/@radix-ui')) return 'vendor-radix'
          if (id.includes('node_modules/lucide-react')) return 'vendor-icons'
          if (id.includes('node_modules')) return 'vendor'
          return undefined
        },
        assetFileNames: (assetInfo) => {
          if (assetInfo.names?.some((n) => n.endsWith('.css'))) {
            return 'islands.css'
          }
          return 'assets/[name][extname]'
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
})
