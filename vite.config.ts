import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 相对 base：源码可挂在 GitHub Pages 任意子路径下，不需要改配置
export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: {
    alias: { '@': '/src' },
  },
  build: { target: 'es2022' },
  server: { host: '127.0.0.1', port: 5173 },
})
