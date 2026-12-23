import { defineConfig } from 'cf/config';

// Worker deployed by `cf deploy` in Cloudflare Workers Builds.
// The site is fully prerendered: no bindings are declared.
export default defineConfig({
  worker: {
    name: 'shift-hackathon-com',
    // Pins Workers runtime behaviour to the date this config was written.
    compatibilityDate: '2026-12-16',
    assets: {
      // Clean URLs without a trailing slash, matching the canonical tags.
      htmlHandling: 'drop-trailing-slash',
      notFoundHandling: '404-page',
    },
  },
});
