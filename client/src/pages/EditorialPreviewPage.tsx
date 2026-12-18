import { useEffect, useState } from 'react';
import { ArrowLeft, Eye, LoaderCircle } from 'lucide-react';
import { useLocation, useRoute } from 'wouter';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import LegalPageLayout from '@/components/legal/LegalPageLayout';
import { getEditorialDraft, getEditorialDraftUserMessage } from '@/lib/editorialDrafts';
import { EDITORIAL_PANEL_ENABLED } from '@/lib/editorialFeatureFlag';
import { buildEditorialPreviewPage } from '@/lib/editorialPreview';
import { hydrateEditorialDraft } from '@/lib/editorialEditorModel';
import { resolveEditorialDraftMedia } from '@/lib/editorialMedia';
import type { LegalPageModel } from '@/lib/legalPages';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { getEditorialResearchReceipt } from '@/lib/editorialResearchReceipt';

const EditorialPreviewPage = () => {
  const [, params] = useRoute('/admin/editorial/preview/:id');
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { user } = useAuth();
  const [page, setPage] = useState<LegalPageModel | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!EDITORIAL_PANEL_ENABLED || !params?.id) {
      navigate('/admin?tab=editorial');
      return;
    }

    let mounted = true;
    let revokePreview = () => {};
    setIsLoading(true);
    getEditorialDraft(params.id)
      .then(async (draft) => {
        if (!mounted) return;
        if (!draft) {
          toast({ title: 'Rascunho não encontrado', description: 'Salve o artigo antes de abrir a prévia.', variant: 'destructive' });
          navigate('/admin?tab=editorial');
          return;
        }
        const resolved = await resolveEditorialDraftMedia(hydrateEditorialDraft(draft));
        if (!mounted) {
          resolved.revoke();
          return;
        }
        revokePreview = resolved.revoke;
        const receipt = user?.id
          ? await getEditorialResearchReceipt(user.id, params.id, resolved.draft.revision).catch(() => null)
          : null;
        setPage(buildEditorialPreviewPage(resolved.draft, receipt?.grounding));
      })
      .catch((error) => {
        if (!mounted) return;
        toast({ title: 'Prévia indisponível', description: getEditorialDraftUserMessage(error, 'carregar'), variant: 'destructive' });
        navigate('/admin?tab=editorial');
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    return () => {
      mounted = false;
      revokePreview();
    };
  }, [navigate, params?.id, toast, user?.id]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
          Carregando prévia administrativa...
        </div>
      </div>
    );
  }

  if (!page) return null;

  return (
    <div className="editorial-preview-page">
      <div className="editorial-preview-page__admin-shell">
        <div className="editorial-preview-page__admin-bar" role="region" aria-label="Controles da pré-visualização administrativa">
          <div className="editorial-preview-page__admin-bar-inner">
            <div className="editorial-preview-page__admin-status">
              <Eye className="h-5 w-5 text-primary" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-foreground">Pré-visualização administrativa — conteúdo não publicado</p>
              </div>
              <Badge variant="outline" className="border-primary/40 text-primary">Rascunho</Badge>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => navigate(`/admin?tab=editorial&draft=${encodeURIComponent(params?.id ?? '')}&step=4`)}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Voltar ao editor
            </Button>
          </div>
        </div>
      </div>
      <LegalPageLayout page={page} />
    </div>
  );
};

export default EditorialPreviewPage;
