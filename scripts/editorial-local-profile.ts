export type EditorialLocalProfile = 'emulator' | 'production';

export interface EditorialLocalProfileEnvironment {
  env: NodeJS.ProcessEnv;
  emulator: boolean;
  profile: EditorialLocalProfile;
}

export const resolveEditorialLocalProfile = (
  args: string[],
  env: NodeJS.ProcessEnv = process.env,
): EditorialLocalProfile => {
  let requested = env.EDITORIAL_LOCAL_PROFILE?.trim();
  const flagIndex = args.indexOf('--profile');
  if (flagIndex >= 0) {
    const value = args[flagIndex + 1]?.trim();
    if (!value) throw new Error('Informe o perfil após --profile: emulator ou production.');
    requested = value;
  }
  if (!requested || requested === 'emulator') return 'emulator';
  if (requested === 'production') return 'production';
  throw new Error('Perfil local inválido. Use emulator ou production.');
};

/**
 * Prepara o ambiente do perfil local explícito. O perfil production não sobe
 * emuladores nem restaura fixtures e não autoriza publicação oficial por si:
 * VITE_EDITORIAL_PUBLICATIONS_ENABLED só é preservado se vier configurado.
 */
export const buildEditorialLocalProfileEnv = (
  profile: EditorialLocalProfile,
  sourceEnv: NodeJS.ProcessEnv = process.env,
): EditorialLocalProfileEnvironment => {
  const env: NodeJS.ProcessEnv = { ...sourceEnv };
  if (profile === 'production') {
    env.VITE_EDITORIAL_PANEL_ENABLED = 'true';
    env.VITE_EDITORIAL_DRAFTS_MODE = 'production';
    env.VITE_EDITORIAL_PRODUCTION_ENABLED = 'true';
    env.VITE_FIREBASE_EMULATOR = 'false';
    env.VITE_EDITORIAL_AI_LOCAL_ENABLED = 'true';
    env.EDITORIAL_AI_AUTH_MODE = 'production';
    if (env.VITE_EDITORIAL_PUBLICATIONS_ENABLED === undefined) delete env.VITE_EDITORIAL_PUBLICATIONS_ENABLED;
    const missing = [
      ['FIREBASE_PROJECT_ID', env.FIREBASE_PROJECT_ID],
      ['FIREBASE_API_KEY', env.FIREBASE_API_KEY],
      ['VITE_MEDIA_API_URL', env.VITE_MEDIA_API_URL],
    ].filter(([, value]) => !value?.trim()).map(([name]) => name);
    if (missing.length > 0) {
      throw new Error(`Perfil local production incompleto: configure ${missing.join(', ')} fora do controle de versão.`);
    }
    return { env, emulator: false, profile };
  }
  env.VITE_EDITORIAL_PANEL_ENABLED = 'true';
  env.VITE_EDITORIAL_DRAFTS_MODE = 'emulator';
  env.VITE_EDITORIAL_PRODUCTION_ENABLED = 'false';
  env.VITE_FIREBASE_EMULATOR = 'true';
  env.VITE_EDITORIAL_AI_LOCAL_ENABLED = 'true';
  env.EDITORIAL_AI_AUTH_MODE = 'emulator';
  return { env, emulator: true, profile };
};
