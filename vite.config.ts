import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Rewrites Vite's default `<script type="module" crossorigin ...>` tag into a
 * classic non-module `<script defer src="./...">` tag at the end of `<body>`.
 * Classic IIFE scripts avoid CORS/opaque-origin failures inside sandboxed
 * itch.io iframes and `file://` contexts.
 */
function classicItchScriptPlugin(): Plugin {
  return {
    name: 'classic-itch-script',
    enforce: 'post',
    apply: 'build',
    transformIndexHtml(html) {
      let scriptSrc = '';
      const stripped = html
        .replace(/<link[^>]*rel=["']modulepreload["'][^>]*>\s*/gi, '')
        .replace(
          /<script\s+[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*><\/script>\s*/gi,
          (_match, src: string) => {
            scriptSrc = src;
            return '';
          },
        );

      if (!scriptSrc) {
        return stripped;
      }

      const normalizedSrc = scriptSrc.startsWith('./') || scriptSrc.startsWith('../')
        ? scriptSrc
        : `./${scriptSrc.replace(/^\/+/, '')}`;

      return stripped.replace(
        /<\/body>/i,
        `    <script defer src="${normalizedSrc}"></script>\n  </body>`,
      );
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [classicItchScriptPlugin()],
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    sourcemap: false,
    modulePreload: false,
    rollupOptions: {
      output: {
        format: 'iife',
        name: 'TenSecondBulkhead',
        entryFileNames: 'assets/game-[hash].js',
        inlineDynamicImports: true,
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
