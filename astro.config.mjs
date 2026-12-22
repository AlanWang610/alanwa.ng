import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import fontCheck from './scripts/font-check.mjs';

export default defineConfig({
  site: 'https://alanwa.ng',
  output: 'static',
  integrations: [sitemap(), fontCheck()],
  build: {
    assets: '_assets',
  },
  // fonts stay files of their own, however small: none is folded into the stylesheet
  vite: { build: { assetsInlineLimit: 0 } },
  // the addresses the site had before it became a book
  redirects: {
    '/discipline': '/workouts/',
    '/instruction': '/teaching/',
    '/work': '/projects/',
    '/work/[slug]': '/projects/[slug]',
    '/work/placeholder': '/projects/',
    '/essays': '/writing/',
    '/essays/space-and-contrast': '/writing/',
  },
});
