import { defineConfig, type Plugin, searchForWorkspaceRoot } from 'vite';
import react from '@vitejs/plugin-react';
import * as path from 'path';
import tailwindcss from '@tailwindcss/vite';
import { read } from '../../packages/organization-info/organization-info';
import { legalDocuments } from '../../packages/organization-info/vite';
import { samplePrints } from '../../packages/sample-prints/vite';
import { slicerEngine } from '../../packages/slicer-engine/vite';
// A relative path, so Vite bundles it with this config; Node cannot resolve its extensionless
// imports from the package export.
import { OrganizationInfoSchema } from '../../packages/api-client/src/gen/organization/v1/organization_info_pb';
import pkg from './package.json';

const { title } = read(OrganizationInfoSchema);

/**
 * Links the brand the server builds from its database, render-blocking so the first paint is
 * already branded. Injected rather than written in index.html, so the build does not try to
 * bundle a file only the running server has.
 */
function brandStylesheet(): Plugin {
  return {
    name: 'armada-brand',
    transformIndexHtml: () => [
      {
        tag: 'link',
        attrs: { rel: 'stylesheet', href: '/api/brand.css' },
        injectTo: 'head',
      },
    ],
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    slicerEngine(),
    samplePrints(),
    legalDocuments(),
    brandStylesheet(),
    {
      name: 'organization-title',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) => html.replaceAll('%ORGANIZATION_TITLE%', title),
      },
    },
  ],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  // Every asset is its own file, never an inline data: URL, which the deployed Content Security
  // Policy blocks.
  build: { assetsInlineLimit: 0 },
  // The slicer's job worker is a module, since it imports the engine.
  worker: { format: 'es' },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
    // packages/ sits outside this project, so its files would not find this project's installs.
    dedupe: ['@bufbuild/protobuf', 'react', 'react-dom'],
  },
  server: {
    port: 5174,
    fs: { allow: [searchForWorkspaceRoot(process.cwd())] },
    // Same-origin /api and /auth in development, as Caddy provides in deployment. The dev
    // compose stack points these at its containers.
    proxy: {
      // The server builds upload URLs from Host, which must be the browser's origin.
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:8000',
        changeOrigin: false,
      },
      '/auth': {
        target: process.env.KEYCLOAK_PROXY_TARGET ?? 'http://127.0.0.1:8080',
        xfwd: true,
      },
    },
  },
});
