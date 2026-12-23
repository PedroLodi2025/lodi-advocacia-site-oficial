/** Configuração pública do preview. Nunca incluir credenciais de serviço aqui. */
export const PRODUCTION_PROJECT_ID = 'lodiadvocacia-79fd5';
export const PRODUCTION_SITE_ORIGIN = 'https://lodiadvocacia.com.br';
export const PRODUCTION_MEDIA_ORIGIN = 'https://media.lodiadvocacia.com.br';

export const requirePreviewProject = (value: string | undefined): string => {
  const project = value?.trim() || '';
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) || project === PRODUCTION_PROJECT_ID) {
    throw new Error('Preview: configure um projeto Firebase separado do site oficial.');
  }
  return project;
};

export const requirePreviewOrigin = (value: string | undefined, productionOrigin: string, label: string): string => {
  let url: URL;
  try { url = new URL(value?.trim() || ''); } catch { throw new Error(`Preview: configure ${label} com uma URL HTTPS própria.`); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/'
    || url.origin === productionOrigin || url.hostname === 'lodiadvocacia.com.br'
    || url.hostname.endsWith('.lodiadvocacia.com.br')) {
    throw new Error(`Preview: configure ${label} com uma URL HTTPS própria, separada do site oficial.`);
  }
  return url.origin;
};
