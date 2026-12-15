import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

function safeScriptSanitizerPlugin(): Plugin {
  return {
    name: 'safe-script-sanitizer',
    enforce: 'post',
    transformIndexHtml(html: string) {
      return html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (match, attrs, scriptBody) => {
        if (attrs.includes('id="aed-state-slot"')) return match;
        const safeBody = scriptBody
          .replace(/<\/script/gi, '<\\/script')
          .replace(/<!--/g, '<\\!--');
        return `<script${attrs}>${safeBody}</script>`;
      });
    },
  };
}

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
      'xlsx': path.resolve(__dirname, './src/utils/xlsxStub.ts'),
    },
  },
  build: {
    outDir: 'dist-standalone',
    emptyOutDir: true,
    copyPublicDir: false,
    rollupOptions: {
      input: path.resolve(__dirname, 'index.source.html'),
    },
  },
});

