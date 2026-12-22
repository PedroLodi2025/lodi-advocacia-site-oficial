import { useEffect, useState } from 'react';
import { useRoute } from 'wouter';
import LegalPageLayout from '@/components/legal/LegalPageLayout';
import { EDITORIAL_INDEXING_ENABLED, EDITORIAL_PUBLICATIONS_ENABLED } from '@/lib/editorialFeatureFlag';
import { getPublicEditorialArticle } from '@/lib/editorialPublic';
import { buildEditorialPublicationPage } from '@/lib/editorialPreview';
import { resolveEditorialDraftMedia } from '@/lib/editorialMedia';
import type { LegalPageModel } from '@/lib/legalPages';
import NotFound from './NotFound';

const EditorialPublishedPage = () => {
  const [, params] = useRoute('/artigos/:slug');
  const [page, setPage] = useState<LegalPageModel | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!EDITORIAL_PUBLICATIONS_ENABLED || !params?.slug) return;
    let active = true;
    let revoke = () => {};
    setLoading(true);
    setPage(null);
    void getPublicEditorialArticle(params.slug)
      .then(async (publication) => {
        if (!publication || !active) return;
        const resolved = await resolveEditorialDraftMedia(publication);
        if (!active) { resolved.revoke(); return; }
        revoke = resolved.revoke;
        setPage(buildEditorialPublicationPage(resolved.draft, {
          robots: EDITORIAL_INDEXING_ENABLED ? 'index,follow' : 'noindex,nofollow',
        }));
      })
      .catch(() => { if (active) setPage(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; revoke(); };
  }, [params?.slug]);

  if (!EDITORIAL_PUBLICATIONS_ENABLED) return <NotFound />;
  if (loading) return <main className="flex min-h-screen items-center justify-center" aria-live="polite">Carregando artigo...</main>;
  return page ? <LegalPageLayout page={page} /> : <NotFound />;
};

export default EditorialPublishedPage;
