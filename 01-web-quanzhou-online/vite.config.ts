import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    // Three.js 单体核心引擎 minified 约 670 kB，配合 manualChunks 将引擎、扩展、React 与业务场景独立拆包缓存
    chunkSizeWarningLimit: 750,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/three/examples/')) {
            return 'vendor-three-addons';
          }
          if (id.includes('node_modules/three/')) {
            return 'vendor-three-core';
          }
          return undefined;
        },
      },
    },
  },
});
