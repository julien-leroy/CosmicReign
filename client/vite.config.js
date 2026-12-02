import {defineConfig} from 'vite';
import {resolve} from 'node:path';

export default defineConfig({
  base: './',
  build: {
    outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 1200,
    rollupOptions: {input: {site: resolve(__dirname, 'index.html'), play: resolve(__dirname, 'play.html'), guide: resolve(__dirname, 'guide.html')}}
  },
  server: {port: 5173, proxy: {'/api': 'http://localhost:9500'}}
});
