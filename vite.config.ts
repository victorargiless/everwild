import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Modo normal: dist/ servido por server/index.ts (juego + WebSocket en el mismo puerto).
// Modo artifact: misma página sin cooperativo, para publicar como vista previa.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: './',
  define: { __COOP__: JSON.stringify(mode !== 'artifact') },
  build: { outDir: mode === 'artifact' ? 'dist-artifact' : 'dist', target: 'es2022', chunkSizeWarningLimit: 3000 },
  server: { port: 5173, proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } } },
}))
