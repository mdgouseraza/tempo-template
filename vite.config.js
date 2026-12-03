import { defineConfig } from 'vite';

// Multi-page app: public site at /, admin dashboard at /admin/
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        admin: 'admin/index.html',
      },
    },
  },
});
