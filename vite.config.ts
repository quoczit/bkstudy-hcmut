import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { geminiDevProxyPlugin } from './server/geminiMiddleware';

export default defineConfig({
  plugins: [react(), tailwindcss(), geminiDevProxyPlugin()],
  optimizeDeps: {
    exclude: ['pdfjs-dist'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('pdfjs-dist')) return 'vendor-pdf';
          if (id.includes('pptxgenjs') || id.includes('jszip') || id.includes('mammoth')) {
            return 'vendor-office';
          }
          if (id.includes('katex')) return 'vendor-katex';
          if (id.includes('@supabase')) return 'vendor-supabase';
          if (id.includes('lucide-react')) return 'vendor-icons';
          if (id.includes('react-dom') || id.includes('react/')) return 'vendor-react';
          return undefined;
        },
      },
    },
  },
});
