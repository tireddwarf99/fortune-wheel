import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: 'react/jsx-runtime', replacement: 'preact/compat/jsx-runtime' },
      { find: 'react/jsx-dev-runtime', replacement: 'preact/compat/jsx-dev-runtime' },
      { find: 'react-dom/test-utils', replacement: 'preact/test-utils' },
      { find: 'react-dom/client', replacement: 'preact/compat/client' },
      { find: 'react-dom', replacement: 'preact/compat' },
      { find: 'react', replacement: 'preact/compat' },
    ],
  },
  build: {
    target: 'esnext',
  },
  base: './',
})
