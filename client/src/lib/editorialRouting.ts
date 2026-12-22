import { isUnavailableLegalAreaUrl } from '@/lib/siteConfig';

/**
 * Rotas editoriais locais para os quatro artigos públicos homologados.
 * Os IDs são os documentos reais do Firestore; o mapa não altera esses registros.
 */
export const editorialArticleRoutes = {
  vtkob30AbR7ZSAO8wqBm: '/servicos/bancario/bloqueio-de-contas',
  '3hcYTFbdztOQqyOkvfKB': '/servicos/trabalhista/assedio-moral',
  PYZUPSRm5buz8dwT84kN: '/servicos/consumidor/revisao-de-financiamentos',
  NJhnkTifh4PVWxuMzEhT: '/servicos/previdenciario/bpc-loas-autismo',
} as const;

export const getEditorialArticleRoute = (articleId: string): string | undefined =>
  editorialArticleRoutes[articleId as keyof typeof editorialArticleRoutes];

export interface EditorialArticleDestination {
  href: string;
  external: boolean;
}

export const resolveEditorialArticleDestination = (article: { id: string; url?: string }): EditorialArticleDestination | undefined => {
  const internalRoute = getEditorialArticleRoute(article.id);
  if (internalRoute) return { href: internalRoute, external: false };

  if (article.url && /^\/artigos\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article.url)) {
    return { href: article.url, external: false };
  }

  if (article.url && !isUnavailableLegalAreaUrl(article.url)) {
    return { href: article.url, external: true };
  }

  return undefined;
};
