import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './', // GitHub Pages의 하위 경로에서도 파일을 찾게 한다
  plugins: [react()],
  test: { environment: 'node' },
});
