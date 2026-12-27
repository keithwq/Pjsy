import { defineConfig } from 'vite';
import path from 'node:path';

export default defineConfig(({ mode }) => {
  const edition = mode === 'ceremony' ? 'ceremony' : 'tribute';
  return {
    base: './',
    define: {
      __SCROLL_EDITION__: JSON.stringify(edition),
      'import.meta.env.VITE_EDITION': JSON.stringify(edition),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
        '@data': path.resolve(__dirname, 'data'),
      },
    },
    build: {
      outDir: edition === 'ceremony' ? 'dist-web/ceremony' : 'dist-web/tribute',
      emptyOutDir: true,
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks: {
            'three-core': ['three'],
            'three-loaders': ['three/examples/jsm/loaders/GLTFLoader.js', 'three/examples/jsm/controls/OrbitControls.js'],
          },
        },
      },
    },
    server: {
      port: 5180,
      host: '127.0.0.1',
      strictPort: true,
    },
  };
});
