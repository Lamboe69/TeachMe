/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_WS_BASE_URL?: string;
  readonly VITE_API_TIMEOUT?: string;
  readonly VITE_DEMO_MODE?: string;
  readonly VITE_AUTH_MODE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Build-time demo-mode flag injected by `define` in vite.config.ts. */
declare const __DEMO_MODE__: boolean | undefined;
