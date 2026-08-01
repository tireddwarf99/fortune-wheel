import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    // Целевая среда — Chromium в Electron 29
    target: 'chrome120',
    // Минификация через esbuild (быстро и эффективно, встроено в Vite)
    minify: 'esbuild',
    // Убираем source maps в production — уменьшает размер
    sourcemap: false,
    // Разбиваем на чанки для параллельной загрузки
    rollupOptions: {
      output: {
        manualChunks: {
          // Выносим React в отдельный чанк — кешируется браузером отдельно
          react: ['react', 'react-dom'],
        },
        // Компактные имена файлов
        chunkFileNames: 'assets/[name]-[hash].js',
        entryFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
    // Предупреждение только при превышении 1MB
    chunkSizeWarningLimit: 1000,
  },
})
