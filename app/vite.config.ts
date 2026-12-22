import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

import { execSync } from 'node:child_process'
import { rm } from 'node:fs/promises'
import { resolve } from 'node:path'

/* Which build this is. package.json's version is bumped by hand and so says
   nothing about most deploys — two different builds both call themselves
   0.2.0, and then there is no way to look at a running app and tell whether
   it picked up the last push. The commit is the thing that changes every
   time. Vercel puts it in the environment; locally we ask git; a tarball with
   neither gets an honest 'local'. */
const COMMIT =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ??
  (() => {
    try {
      return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString().trim()
    } catch {
      return 'local'
    }
  })()

import pkg from './package.json'

/* The demo covers live in public/ so the dev server can serve them at the
   /covers/ paths the fixture stores. Nothing in a build ever asks for them —
   the fixture itself is gone from the bundle — so shipping 1.9MB of jpgs to
   the edge would be dead weight on every deploy. Dropped after the bundle is
   written, which is also after the service worker has been generated, so the
   precache manifest is unaffected. */
function dropDemoCovers() {
  return {
    name: 'drop-demo-covers',
    apply: 'build' as const,
    enforce: 'post' as const,
    async closeBundle() {
      await rm(resolve(__dirname, 'dist/covers'), { recursive: true, force: true })
    },
  }
}

export default defineConfig({
  /* one source of truth for the version — package.json — so the About card
     can't drift from what was actually released */
  define: {
    /* store builds (npm run ios / android) delete web-only code: see native.ts */
    __STORE__: JSON.stringify(process.env.VITE_STORE === '1'),
    /* the seasonal Wrapped card on Home: website and Android only. The iOS build
       drops it at build time (App Review 5.6), see wrapped/season.ts */
    __HOME_WRAP__: JSON.stringify(process.env.VITE_STORE !== '1' || process.env.VITE_HOME_WRAP === '1'),
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_COMMIT__: JSON.stringify(COMMIT),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      /* src/pwa.ts registers the worker instead of the plugin's injected
         snippet — holding the registration is the only way to offer a
         "Check for updates" button, since without it there is nothing to
         call .update() on. */
      injectRegister: null,
      /* No includeAssets: globPatterns below already sweeps everything
         copied out of public/, so listing the icons there as well would be
         pure duplication — and worse, includeAssets entries land in the
         manifest where globIgnores cannot reach them, which is how og-2.png
         got precached the first time.

         It does not make the manifest duplicate-free, though: the plugin
         also injects everything in manifest.icons below, on top of
         globPatterns. Six icons are therefore listed twice — 21 entries,
         15 unique files. That is cosmetic and deliberate to leave alone:
         workbox-precaching ignores an exact repeat of a url+revision pair,
         so nothing is fetched or stored twice, and the alternative is
         either dropping the icons from the web app manifest (they have to
         be there) or hand-filtering the injection. */
      manifest: {
        id: '/',
        name: 'Flyleaf Press',
        short_name: 'Flyleaf',
        description: 'Write long book reviews and share them whole, as printed cards — and every month as a collage.',
        lang: 'en',
        dir: 'ltr',
        categories: ['books', 'lifestyle', 'productivity'],
        theme_color: '#F4F2ED',
        background_color: '#F4F2ED',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-256.png', sizes: '256x256', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-384.png', sizes: '384x384', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          /* the mark sits small in these two so Android's circle crop can't
             clip a petal off */
          { src: 'icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Add a book', short_name: 'Add', url: '/add' },
          { name: 'This month’s collage', short_name: 'Collage', url: '/collage' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2}'],
        /* the iOS launch images are a megabyte the app never reads — Safari
           fetches them itself at install time, so they stay out of precache.
           The demo covers are not in the deploy at all (see dropDemoCovers
           below); this keeps them out of the manifest on the dev-adjacent
           builds too, so the two can never disagree. */
        /* og.png is the link-preview card — it is fetched by other people's
           servers, never by the app, so precaching it would be 47KB of
           offline storage for an image no client will ever ask for. */
        globIgnores: ['**/splash/**', '**/covers/**', '**/og-*.png'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        /* No runtime font caching any more: the faces are served from this
           origin and swept up by globPatterns above, so they are precached
           like the rest of the app. The Google Fonts entries that used to be
           here cached OPAQUE responses (statuses: [0, 200]) — which is what
           made a shared card come out in the wrong face, since html-to-image
           cannot read a font it is handed opaquely. */
      },
    }),
    dropDemoCovers(),
  ],
})
