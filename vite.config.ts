import { defineConfig } from 'vite';

// base './' → dist 폴더를 아무 정적 호스팅에 올려도 경로가 맞는다
export default defineConfig({
  base: './',
  server: { port: 5191, host: true },
  build: {
    // three(3D 엔진)는 크지만 꼭 필요하다 → 따로 떼어 브라우저 캐시를 오래 쓴다
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/examples')) return 'three-extras';
          if (id.includes('node_modules/three')) return 'three';
          // pixelfx는 게임 코드에서 동적 import로만 불러 → 이 덩어리는 타이틀이 뜬 뒤 따로 받는다
          if (id.includes('node_modules/pixelfx')) return 'pixelfx';
        },
      },
    },
  },
});
