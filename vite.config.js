import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        entryFileNames: 'dwf2svg.js',
        chunkFileNames: 'dwf2svg-[name].js',
        assetFileNames: (assetInfo) => {
          const name = (assetInfo.names && assetInfo.names[0]) || assetInfo.name || '';
          if (name.endsWith('.css')) return 'dwf2svg.css';
          if (name.endsWith('.bin')) return 'dictionary.bin';
          return 'assets/[name][extname]';
        },
      },
    },
  },
});
