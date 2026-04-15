const { defineConfig } = require('vite');
const react = require('@vitejs/plugin-react');
const path = require('path');

module.exports = defineConfig({
  root: path.resolve(__dirname, 'src'),
  envDir: __dirname,
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3002,
    strictPort: true
  },
  preview: {
    host: '0.0.0.0',
    port: 3002,
    strictPort: true
  },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
    sourcemap: true
  }
});
