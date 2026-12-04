import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { port: 8080 },
  build: {
    rollupOptions: {
      output: {
        // Libraries change less often than app code; separate chunks stay cached.
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          supabase: ['@supabase/supabase-js'],
          data: ['@tanstack/react-query', 'zod', 'react-hook-form', '@hookform/resolvers'],
          ui: ['@radix-ui/react-dialog', 'lucide-react', 'sonner', 'date-fns'],
        },
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
