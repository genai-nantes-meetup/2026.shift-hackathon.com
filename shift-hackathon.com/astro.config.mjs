import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { loadEnv } from 'vite';
import { DEFAULT_SITE_URL } from './src/data/site.ts';

// The SITE_URL variable (build variable or .env) overrides the public URL, e.g. for a preview.
const SITE_URL = (
  loadEnv('production', process.cwd(), 'SITE_').SITE_URL || DEFAULT_SITE_URL
).replace(/\/+$/, '');

export default defineConfig({
  site: SITE_URL,
  server: { port: 4324 },
  // Inline all page CSS instead of a separate <link> — the site ships only a few KB of CSS per
  // page, so inlining removes a render-blocking request entirely (was costing ~300ms of LCP).
  build: { inlineStylesheets: 'always' },
  // Images are optimized at build time: no runtime Images binding is needed.
  adapter: cloudflare({ imageService: 'compile' }),
  // The adapter otherwise adds a SESSION KV binding; the site has no sessions.
  session: false,
  integrations: [
    react(),
    sitemap({
      changefreq: 'weekly',
      priority: 0.7,
      serialize(item) {
        // The home page carries the maximum priority.
        if (item.url === `${SITE_URL}/`) item.priority = 1.0;
        return item;
      },
    }),
  ],
  vite: {
    // Force a single React instance so deps like `motion` don't get their own
    // bundled copy (avoids "Invalid hook call / more than one copy of React").
    resolve: {
      dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'motion'],
    },
  },
});
