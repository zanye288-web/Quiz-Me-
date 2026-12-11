import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
    dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'lucide-react',
      'motion',
      'motion/react',
      'lottie-web/build/player/lottie_svg',
      'recharts',
      'three',
      'three/examples/jsm/controls/OrbitControls.js',
      'three/examples/jsm/environments/RoomEnvironment.js',
      'jspdf',
      'pptxgenjs',
      'canvas-confetti',
      'firebase/app',
      'firebase/auth',
      'firebase/firestore',
      '@supabase/supabase-js',
      'jszip',
      'katex',
      'zod',
      'pdfjs-dist/legacy/build/pdf.mjs',
    ],
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    // HMR is disabled in AI Studio via DISABLE_HMR env var.
    hmr: process.env.DISABLE_HMR !== 'true',
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('firebase')) return 'vendor-firebase';
            if (id.includes('three')) return 'vendor-three';
            if (id.includes('katex')) return 'vendor-katex';
            if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts';
            if (id.includes('pptxgenjs') || id.includes('jspdf') || id.includes('html2canvas')) {
              return 'vendor-export';
            }
            if (id.includes('lucide-react') || id.includes('motion') || id.includes('lottie-web')) {
              return 'vendor-ui';
            }
            if (id.includes('@supabase')) return 'vendor-supabase';
          }
        },
      },
    },
  },
});
