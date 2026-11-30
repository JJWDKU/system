import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'

// 개발 중에는 /api 요청을 백엔드(FastAPI)로 넘긴다. 백엔드와 같은 API_PORT를 읽는다. (기본 8799)
// 백엔드에는 CORS 설정이 없어서, 화면에서 백엔드 주소를 직접 부르지 않고 이 프록시를 거친다.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss()],
    // shadcn/ui 부품은 @/components/ui/... 로 불러온다
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { proxy: { '/api': `http://127.0.0.1:${env.API_PORT ?? 8799}` } },
  }
})
