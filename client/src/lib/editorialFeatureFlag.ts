/**
 * O editor novo só fica disponível quando habilitado explicitamente no
 * ambiente local. Ausência da variável, desenvolvimento e produção mantêm o
 * painel legado sem alteração.
 */
export const EDITORIAL_PANEL_ENABLED = import.meta.env?.VITE_EDITORIAL_PANEL_ENABLED === 'true';

export type EditorialDraftsMode = 'memory' | 'emulator';

export const EDITORIAL_DRAFTS_MODE: EditorialDraftsMode =
  import.meta.env?.VITE_EDITORIAL_DRAFTS_MODE === 'emulator' ? 'emulator' : 'memory';
