/// <reference types="vite/client" />
/// <reference types="vitest" />

interface ImportMetaEnv {
  readonly DEV: boolean
  readonly VITEST: boolean
}

interface ImportMeta {
  readonly env: ImportMetaEnv
  readonly vitest?: boolean
}
