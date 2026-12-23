/**
 * Flags do Lodi Editorial.
 *
 * O modo de armazenamento é selecionado explicitamente e nunca cai
 * silenciosamente para memória quando uma configuração produtiva está
 * incompleta. A publicação oficial exige autorização própria, além do modo.
 */

import { PRODUCTION_MEDIA_ORIGIN, requirePreviewOrigin, requirePreviewProject } from './previewEnvironment';

export type EditorialDraftsMode = 'memory' | 'emulator' | 'production';

export interface EditorialRuntimeEnv {
  DEV?: boolean;
  PROD?: boolean;
  VITE_EDITORIAL_PANEL_ENABLED?: string;
  VITE_EDITORIAL_DRAFTS_MODE?: string;
  VITE_FIREBASE_EMULATOR?: string;
  VITE_EDITORIAL_PRODUCTION_ENABLED?: string;
  VITE_EDITORIAL_PUBLICATIONS_ENABLED?: string;
  VITE_EDITORIAL_INDEXING_ENABLED?: string;
  VITE_EDITORIAL_AI_LOCAL_ENABLED?: string;
  VITE_MEDIA_API_URL?: string;
  VITE_EDITORIAL_ENVIRONMENT?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
}

export interface EditorialRuntimeConfig {
  draftsMode: EditorialDraftsMode;
  draftsConfigError: string | null;
  productionEnabled: boolean;
  mediaConfigured: boolean;
  panelEnabled: boolean;
  publicationsEnabled: boolean;
  indexingEnabled: boolean;
  aiLocalEnabled: boolean;
}

const rawDraftsMode = (env: EditorialRuntimeEnv): EditorialDraftsMode | 'invalid' => {
  const value = env.VITE_EDITORIAL_DRAFTS_MODE?.trim();
  if (!value || value === 'memory') return 'memory';
  if (value === 'emulator' || value === 'production') return value;
  return 'invalid';
};

export const resolveEditorialRuntimeConfig = (env: EditorialRuntimeEnv = {}): EditorialRuntimeConfig => {
  const parsedMode = rawDraftsMode(env);
  const draftsMode: EditorialDraftsMode = parsedMode === 'invalid' ? 'memory' : parsedMode;
  const emulatorRequested = env.VITE_FIREBASE_EMULATOR === 'true';
  const productionEnabled = env.VITE_EDITORIAL_PRODUCTION_ENABLED === 'true';
  const mediaConfigured = Boolean(env.VITE_MEDIA_API_URL?.trim());
  const panelEnabled = env.VITE_EDITORIAL_PANEL_ENABLED === 'true';
  const publicationsRequested = env.VITE_EDITORIAL_PUBLICATIONS_ENABLED === 'true';

  let draftsConfigError: string | null = null;
  if (env.VITE_EDITORIAL_ENVIRONMENT === 'preview') {
    try {
      requirePreviewProject(env.VITE_FIREBASE_PROJECT_ID);
      requirePreviewOrigin(env.VITE_MEDIA_API_URL, PRODUCTION_MEDIA_ORIGIN, 'VITE_MEDIA_API_URL');
      if (emulatorRequested || draftsMode === 'emulator') throw new Error('Preview: não use os emuladores locais no build remoto.');
      if (draftsMode !== 'production' || !productionEnabled) throw new Error('Preview: configure o armazenamento editorial no projeto Firebase isolado.');
      for (const key of ['VITE_EDITORIAL_PANEL_ENABLED', 'VITE_EDITORIAL_PUBLICATIONS_ENABLED', 'VITE_EDITORIAL_INDEXING_ENABLED']) {
        if (env[key as keyof EditorialRuntimeEnv] !== 'true' && env[key as keyof EditorialRuntimeEnv] !== 'false') {
          throw new Error(`Preview: configure ${key} explicitamente como true ou false.`);
        }
      }
      if (env.VITE_EDITORIAL_INDEXING_ENABLED === 'true') throw new Error('Preview: a indexação deve permanecer desativada.');
    } catch (error) { draftsConfigError = (error as Error).message; }
  }
  if (parsedMode === 'invalid') {
    draftsConfigError = 'Modo de armazenamento editorial inválido. Use memory, emulator ou production.';
  } else if (parsedMode === 'production') {
    if (emulatorRequested) {
      draftsConfigError = 'O modo de produção editorial não pode ser combinado com o Firebase Emulator.';
    } else if (!productionEnabled) {
      draftsConfigError = 'O modo de produção editorial exige VITE_EDITORIAL_PRODUCTION_ENABLED=true.';
    }
  } else if (productionEnabled) {
    draftsConfigError = 'VITE_EDITORIAL_PRODUCTION_ENABLED=true só pode ser usado com VITE_EDITORIAL_DRAFTS_MODE=production.';
  }

  const publicationsEnabled = publicationsRequested && draftsConfigError === null
    && ((draftsMode === 'emulator' && env.DEV === true && emulatorRequested)
      || (draftsMode === 'production' && productionEnabled && !emulatorRequested));

  return {
    draftsMode,
    draftsConfigError,
    productionEnabled,
    mediaConfigured,
    panelEnabled,
    publicationsEnabled,
    indexingEnabled: publicationsEnabled && env.PROD === true && env.VITE_EDITORIAL_ENVIRONMENT !== 'preview' && env.VITE_EDITORIAL_INDEXING_ENABLED === 'true',
    aiLocalEnabled: env.DEV === true && env.VITE_EDITORIAL_AI_LOCAL_ENABLED === 'true',
  };
};

export const EDITORIAL_RUNTIME_CONFIG = resolveEditorialRuntimeConfig(
  (typeof import.meta !== 'undefined' ? import.meta.env : undefined) as EditorialRuntimeEnv | undefined,
);

export const EDITORIAL_PANEL_ENABLED = EDITORIAL_RUNTIME_CONFIG.panelEnabled;
export const EDITORIAL_DRAFTS_MODE = EDITORIAL_RUNTIME_CONFIG.draftsMode;
export const EDITORIAL_DRAFTS_CONFIG_ERROR = EDITORIAL_RUNTIME_CONFIG.draftsConfigError;
export const EDITORIAL_PRODUCTION_ENABLED = EDITORIAL_RUNTIME_CONFIG.productionEnabled;
export const EDITORIAL_MEDIA_CONFIGURED = EDITORIAL_RUNTIME_CONFIG.mediaConfigured;

/** Leitura pública: emulador local ou configuração produtiva explicitamente autorizada. */
export const EDITORIAL_PUBLICATIONS_ENABLED = EDITORIAL_RUNTIME_CONFIG.publicationsEnabled;

/** Indexação pública exige também build de produção e autorização de publicação. */
export const EDITORIAL_INDEXING_ENABLED = EDITORIAL_RUNTIME_CONFIG.indexingEnabled;

/** A IA local é independente do modo de persistência editorial. */
export const EDITORIAL_AI_LOCAL_ENABLED = EDITORIAL_RUNTIME_CONFIG.aiLocalEnabled;
