import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  base: mode === 'production' ? '/diffsentry/' : '/',
  plugins: [react()],
  build: {
    sourcemap: true,
  },
}));
