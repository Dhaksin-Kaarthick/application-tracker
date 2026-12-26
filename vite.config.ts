import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: { watch: { ignored: ['**/data/**'] } },
  build: {
    rolldownOptions: { input: ['index.html', 'privacy.html', 'terms.html'] },
    // The site's security policy only allows fonts from real files, not ones embedded in the stylesheet.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
  },
});
