import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // npm run dev로 화면만 고칠 때, /api 요청은 옆 창에서 띄운 wrangler(8788)로 넘긴다
    proxy: { '/api': 'http://localhost:8788' },
  },
})
