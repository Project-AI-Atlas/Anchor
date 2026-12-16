import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative base ensures clean asset loading at https://project-ai-atlas.github.io/Anchor/
  base: './',
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
