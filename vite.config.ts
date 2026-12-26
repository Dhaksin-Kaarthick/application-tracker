import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: { watch: { ignored: ['**/data/**'] } },
  build: { rolldownOptions: { input: ['index.html', 'privacy.html', 'terms.html'] } },
});
