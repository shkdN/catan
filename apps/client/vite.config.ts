import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@catan/engine': path.resolve(
        __dirname,
        '../../packages/engine/src/index.ts',
      ),
      '@catan/shared': path.resolve(
        __dirname,
        '../../packages/shared/src/index.ts',
      ),
    },
  },
  server: {
    port: 5173,
    allowedHosts: ['versicular-houndy-tamra.ngrok-free.dev'],
    hmr: {
      port: 3002,
      clientPort: 3002,
    },
    proxy: {},
  },
})
