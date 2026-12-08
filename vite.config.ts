import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

// Caminho base relativo: funciona no GitHub Pages (subpasta), em domínio próprio e no Cloudflare Pages sem mudanças.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: env.VITE_BASE_PATH || './',
    plugins: [react(), tailwindcss()],
    // Um único caminho para cada módulo: sem isso o mesmo contexto React pode ser carregado duas vezes.
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    build: {
      target: 'es2022',
      sourcemap: false,
    },
    server: { port: 5173 },
    preview: { port: 4173 }
  };
});
