import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

function safeScriptSanitizerPlugin(): Plugin {
  return {
    name: 'safe-script-sanitizer-form',
    enforce: 'post',
    transformIndexHtml(html: string) {
      return html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (_match, attrs, scriptBody) => {
        const safeBody = scriptBody
          .replace(/<\/script/gi, '<\\/script')
          .replace(/<!--/g, '<\\!--');
        return `<script${attrs}>${safeBody}</script>`;
      });
    },
  };
}

/**
 * Isolated single-file build for the PUBLIC contractor quote web form.
 * Security guarantee: bundles ONLY src/form/* and pure types/codec.
 * ZERO internal app views, ZERO budgets, ZERO internal prices or seed data.
 */
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    viteSingleFile({
      removeViteModuleLoader: true,
      useRecommendedBuildConfig: true,
    }),
    safeScriptSanitizerPlugin(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  build: {
    outDir: 'dist-form',
    emptyOutDir: true,
    copyPublicDir: false,
    rollupOptions: {
      input: path.resolve(__dirname, 'formulario.source.html'),
    },
  },
});
