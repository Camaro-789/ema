import path from 'path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

/**
 * Configuración de Vite para el cliente web unificado (`frontend/`):
 * Genera un bundle determinístico (`islands.js` + `islands.css`) en `frontend/dist/`
 * servido por FastAPI en `/ui-islands/`, mientras los recursos estáticos viven en
 * `frontend/public/` y el shell en `frontend/index.html`.
 */
export default defineConfig({
  base: '/ui-islands/',
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    copyPublicDir: false,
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
          const norm = id.replace(/\\/g, '/')
          if (norm.includes('node_modules/react') || norm.includes('node_modules/scheduler')) {
            return 'vendor-react'
          }
          if (norm.includes('node_modules/@radix-ui')) return 'vendor-radix'
          if (norm.includes('node_modules/lucide-react')) return 'vendor-icons'
          if (norm.includes('node_modules')) return 'vendor'
          if (norm.includes('/src/lib/pop/')) return 'engine-pop'
          if (norm.includes('/src/lib/popPapel/')) return 'engine-pop-papel'
          if (norm.includes('/src/lib/diagrama/')) return 'engine-diagrama'
          if (norm.includes('/src/lib/map/')) return 'engine-map'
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
