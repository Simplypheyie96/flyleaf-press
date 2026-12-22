/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** package.json's version, stamped in at build time — the About card prints it
    so a bug report can say which build it came from. */
declare const __APP_VERSION__: string
declare const __APP_COMMIT__: string
/** true in App Store / Google Play builds (VITE_STORE=1); undefined under tsx scripts */
declare const __STORE__: boolean
declare const __HOME_WRAP__: boolean

interface ImportMetaEnv {
  /** Google OAuth client ID. Public by design — a client ID is not a
      credential, and there is no client secret anywhere in this app. Unset in
      a build means sync across devices hides itself entirely. */
  readonly VITE_GOOGLE_CLIENT_ID?: string
  /** The iOS OAuth client for native Google sign-in in the store app. */
  readonly VITE_GOOGLE_IOS?: string
  /** The Flyleaf account Worker. Unset means https://api.flyleaf.cc; a local
      test points it at the preview Worker, which allows localhost. */
  readonly VITE_FLYLEAF_API?: string
  /** Google Books API key. Optional, and public by design in the same way —
      it is compiled into the bundle, so it must be restricted by HTTP
      referrer in the Google Cloud console, which is what actually protects
      it. Unset, the app simply asks Google Books anonymously and lives with
      the shared per-IP quota. */
  readonly VITE_GOOGLE_BOOKS_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
