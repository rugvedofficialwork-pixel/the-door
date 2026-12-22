import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 5177, host: 'localhost' },
  // two pages: the session, and the side branches' sound lab
  build: { rollupOptions: { input: { main: 'index.html', branchesLab: 'branches-lab.html' } } },
});
