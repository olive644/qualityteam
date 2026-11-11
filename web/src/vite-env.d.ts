/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CHECKLIST_RECEBIMENTO_WEBHOOK?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
