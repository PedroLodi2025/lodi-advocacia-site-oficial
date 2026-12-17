import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, ChevronLeft, ChevronRight, Eye, FilePlus2, Pencil, Save, SlidersHorizontal, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { useLocation } from 'wouter';
import {
  createEditorialDraft,
  deleteEditorialDraft,
  getEditorialDraft,
  getEditorialDraftStore,
  getEditorialDraftUserMessage,
  listEditorialPublications,
  listEditorialDrafts,
  publishEditorialDraft,
  updateEditorialDraft,
  type EditorialDraftInput,
  type EditorialDraftRecord,
} from '@/lib/editorialDrafts';
import {
  changeEditorialCategory,
  createInitialEditorialDraft,
  editorialCategoryOptions,
  getEditorialCategoryImageIssues,
  getEditorialStepIssues,
  formatEditorialIssue,
  hydrateEditorialDraft,
  slugifyEditorialTitle,
  type EditorialEditorStep,
} from '@/lib/editorialEditorModel';
import { getEditorialSources } from '@/lib/editorialModel';
import { formatEditorialHeroTitle } from '@/lib/editorialHeroTitle';
import { EDITORIAL_DRAFTS_MODE } from '@/lib/editorialFeatureFlag';
import {
  createLocalEditorialAsset,
  isEditorialLocalMediaSource,
  prepareEditorialImage,
  listStoredEditorialImages,
  resolveEditorialAssetPreview,
  storeEditorialImage,
  suggestEditorialAltFromFilename,
  type StoredEditorialImage,
  type EditorialCropFocus,
} from '@/lib/editorialMedia';
import type { EditorialArticleDraft, EditorialAssetReference, EditorialBlock, EditorialFaqItem, LegalAreaId } from '@/lib/editorialTypes';
import './editorial-editor.css';

const STEP_LABELS = [
  'Identificação',
  'Conteúdo editorial',
  'Perguntas frequentes',
  'Revisão e salvamento',
] as const;

const inputClassName = 'border-border bg-background text-foreground';

const withoutId = (draft: EditorialDraftRecord | EditorialArticleDraft): EditorialDraftInput => {
  const { id: _id, ...payload } = draft as EditorialDraftRecord;
  return payload;
};

interface LocalPreviewPickerProps {
  label: string;
  previewSrc: string;
  previewAlt: string;
  isProcessing: boolean;
  canRemove: boolean;
  cropFocus?: EditorialCropFocus;
  onSelectFile: (file: File) => void;
  onRemove: () => void;
  onCropChange?: (focus: EditorialCropFocus) => void;
}

const LocalPreviewPicker = ({
  label,
  previewSrc,
  previewAlt,
  isProcessing,
  canRemove,
  cropFocus,
  onSelectFile,
  onRemove,
  onCropChange,
}: LocalPreviewPickerProps) => {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="overflow-hidden rounded-md border border-border bg-muted">
        <img src={previewSrc} alt={previewAlt || 'Prévia da imagem editorial'} className="aspect-[3/2] h-auto max-h-64 w-full object-contain" />
      </div>
      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-border-strong px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary/50 focus-within:ring-2 focus-within:ring-ring">
        <Upload className="h-4 w-4" aria-hidden="true" />
        <span>{isProcessing ? 'Processando imagem...' : 'Selecionar imagem do computador'}</span>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          disabled={isProcessing}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.currentTarget.value = '';
            if (file) onSelectFile(file);
          }}
        />
      </label>
      {canRemove ? (
        <Button type="button" variant="ghost" size="sm" className="h-8 px-2 text-xs text-destructive" onClick={onRemove} disabled={isProcessing}>
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remover imagem própria
        </Button>
      ) : null}
      {cropFocus && onCropChange ? (
        <div className="space-y-2 rounded-md border border-border bg-secondary/20 p-3 text-xs text-muted-foreground">
          <p className="flex items-center gap-2 font-medium text-foreground"><SlidersHorizontal className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Ajustar enquadramento</p>
          <label className="block">Horizontal
            <input type="range" min="0" max="1" step="0.05" value={cropFocus.x} onChange={(event) => onCropChange({ ...cropFocus, x: Number(event.target.value) })} className="mt-1 w-full accent-primary" disabled={isProcessing} />
          </label>
          <label className="block">Vertical
            <input type="range" min="0" max="1" step="0.05" value={cropFocus.y} onChange={(event) => onCropChange({ ...cropFocus, y: Number(event.target.value) })} className="mt-1 w-full accent-primary" disabled={isProcessing} />
          </label>
        </div>
      ) : null}
      <p className="text-[0.6875rem] leading-relaxed text-muted-foreground">
        A imagem é validada, recortada em 3:2, convertida para WebP 1200 × 800 e recebe a marca d’água oficial antes de ser armazenada somente no ambiente local.
      </p>
    </div>
  );
};

const ErrorList = ({ errors }: { errors: string[] }) => {
  if (errors.length === 0) return null;
  return (
    <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
      <div className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <ul className="list-disc space-y-1 pl-4">
          {errors.map((error) => <li key={error}>{error}</li>)}
        </ul>
      </div>
    </div>
  );
};

interface EditorialEditorProps {
  initialDraftId?: string;
  initialStep?: EditorialEditorStep;
}

type EditorialDraftFilter = 'all' | 'draft' | 'review' | 'published';
type PendingEditorialAction = { kind: 'delete' | 'publish'; item: EditorialDraftRecord };

const EditorialEditor = ({ initialDraftId, initialStep = 1 }: EditorialEditorProps) => {
  const { toast } = useToast();
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const [draft, setDraft] = useState<EditorialArticleDraft>(() => createInitialEditorialDraft());
  const [drafts, setDrafts] = useState<EditorialDraftRecord[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<string | undefined>();
  const [step, setStep] = useState<EditorialEditorStep>(1);
  const [highestStep, setHighestStep] = useState<EditorialEditorStep>(1);
  const [errors, setErrors] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [draftFilter, setDraftFilter] = useState<EditorialDraftFilter>('all');
  const [publishedSlugs, setPublishedSlugs] = useState<Set<string>>(new Set());
  const [pendingAction, setPendingAction] = useState<PendingEditorialAction | null>(null);
  const [isProcessingAction, setIsProcessingAction] = useState(false);
  const [localPreviews, setLocalPreviews] = useState<Record<string, string>>({});
  const [processingImages, setProcessingImages] = useState<Record<string, boolean>>({});
  const [cropFocus, setCropFocus] = useState<Record<string, EditorialCropFocus>>({});
  const [localMediaLibrary, setLocalMediaLibrary] = useState<StoredEditorialImage[]>([]);
  const localPreviewsRef = useRef<Record<string, string>>({});
  const sourceFilesRef = useRef<Record<string, File>>({});

  const currentCategory = useMemo(
    () => editorialCategoryOptions.find((category) => category.id === draft.category_id) ?? editorialCategoryOptions[0],
    [draft.category_id],
  );
  const sources = useMemo(() => getEditorialSources(draft.category_id), [draft.category_id]);
  const heroTitleLayout = useMemo(() => formatEditorialHeroTitle(draft.title), [draft.title]);
  const categoryImageIssues = useMemo(() => getEditorialCategoryImageIssues(draft), [draft]);
  const heroImageIsCurrentCategory = currentCategory.editorialImages.some((image) => image.src === draft.hero.src)
    || isEditorialLocalMediaSource(draft.hero.src);

  const replaceLocalPreviews = (next: Record<string, string>) => {
    Object.values(localPreviewsRef.current).forEach((src) => URL.revokeObjectURL(src));
    localPreviewsRef.current = next;
    setLocalPreviews(next);
  };

  const loadLocalPreviews = async (nextDraft: EditorialArticleDraft): Promise<void> => {
    const assets: Array<[string, EditorialAssetReference]> = [
      ['hero', nextDraft.hero],
      ...nextDraft.blocks.map((block, index) => [`block-${index}`, block.image] as [string, EditorialBlock['image']]),
    ];
    const entries = await Promise.all(assets.map(async ([key, asset]) => {
      const preview = await resolveEditorialAssetPreview(asset);
      return preview ? [key, preview.src] as [string, string] : null;
    }));
    replaceLocalPreviews(Object.fromEntries(entries.filter((entry): entry is [string, string] => Boolean(entry))));
  };

  const refreshLocalMediaLibrary = async (): Promise<void> => {
    setLocalMediaLibrary(await listStoredEditorialImages());
  };

  const refreshEditorialList = async (store = getEditorialDraftStore()): Promise<EditorialDraftRecord[]> => {
    const [items, publications] = await Promise.all([listEditorialDrafts(store), listEditorialPublications(store)]);
    setPublishedSlugs(new Set(publications.map((publication) => publication.slug)));
    setDrafts(items);
    return items;
  };

  const restoreLocalAltSuggestions = async (nextDraft: EditorialArticleDraft): Promise<EditorialArticleDraft> => {
    const storedImages = await listStoredEditorialImages();
    const fileNamesBySource = new Map(storedImages.map((image) => [image.src, image.fileName ?? '']));
    const restoreAssetAlt = (asset: EditorialAssetReference): EditorialAssetReference => {
      if (!isEditorialLocalMediaSource(asset.src) || asset.alt.trim().length >= 5) return asset;
      const fileName = fileNamesBySource.get(asset.src);
      return fileName === undefined ? asset : { ...asset, alt: suggestEditorialAltFromFilename(fileName) };
    };
    return {
      ...nextDraft,
      hero: { ...restoreAssetAlt(nextDraft.hero), mode: nextDraft.hero.mode },
      blocks: nextDraft.blocks.map((block) => ({ ...block, image: restoreAssetAlt(block.image) })) as [EditorialBlock, EditorialBlock, EditorialBlock],
    };
  };

  useEffect(() => {
    let mounted = true;
    setIsLoading(true);
    const store = getEditorialDraftStore();
    void refreshLocalMediaLibrary();
    Promise.all([listEditorialDrafts(store), listEditorialPublications(store)])
      .then(async ([items, publications]) => {
        if (mounted) {
          setDrafts(items);
          setPublishedSlugs(new Set(publications.map((publication) => publication.slug)));
        }
        if (!initialDraftId) return;
        const loaded = await getEditorialDraft(initialDraftId, store);
        if (!mounted || !loaded) return;
        const hydrated = await restoreLocalAltSuggestions(hydrateEditorialDraft(loaded));
        setDraft(hydrated);
        await loadLocalPreviews(hydrated);
        setActiveDraftId(initialDraftId);
        setStep(initialStep);
        setHighestStep(initialStep);
        setIsDirty(false);
      })
      .catch((error) => {
        if (mounted) toast({ title: 'Não foi possível recuperar os rascunhos', description: getEditorialDraftUserMessage(error, 'listar'), variant: 'destructive' });
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [initialDraftId, initialStep, toast]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!isDirty) return;
      event.preventDefault();
      event.returnValue = 'Há alterações não salvas.';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => () => {
    Object.values(localPreviewsRef.current).forEach((src) => URL.revokeObjectURL(src));
  }, []);

  const updateDraft = (next: EditorialArticleDraft | ((current: EditorialArticleDraft) => EditorialArticleDraft)) => {
    setDraft((current) => typeof next === 'function' ? next(current) : next);
    setIsDirty(true);
  };

  const updateBlock = (index: number, updates: Partial<EditorialBlock>) => {
    const blocks = draft.blocks.map((block, blockIndex) => blockIndex === index ? { ...block, ...updates } : block) as [EditorialBlock, EditorialBlock, EditorialBlock];
    updateDraft({ ...draft, blocks });
  };

  const updateFaq = (index: number, updates: Partial<EditorialFaqItem>) => {
    const faq = draft.faq.map((item, itemIndex) => itemIndex === index ? { ...item, ...updates } : item);
    updateDraft({ ...draft, faq });
  };

  const handleTitleChange = (title: string) => {
    const slug = slugifyEditorialTitle(title);
    updateDraft({
      ...draft,
      title,
      slug,
      seo: { ...draft.seo, title: title ? `${title} | Lodi Advocacia` : '', canonical_path: slug ? `/artigos/${slug}` : '' },
    });
  };

  const handleSummaryChange = (summary: string) => {
    updateDraft({
      ...draft,
      summary,
      seo: {
        ...draft.seo,
        description: summary ? `Informações gerais sobre ${currentCategory.label.toLowerCase()} e análise individualizada do caso concreto.` : '',
      },
    });
  };

  const handleCategoryChange = (categoryId: LegalAreaId) => {
    updateDraft(changeEditorialCategory({ ...draft, category_id: categoryId }, categoryId));
  };

  const setLocalPreview = (key: string, src: string) => {
    const next = { ...localPreviewsRef.current, [key]: src };
    if (localPreviewsRef.current[key]) URL.revokeObjectURL(localPreviewsRef.current[key]);
    localPreviewsRef.current = next;
    setLocalPreviews(next);
  };

  const clearLocalPreview = (key: string) => {
    const current = localPreviewsRef.current[key];
    if (current) URL.revokeObjectURL(current);
    const next = { ...localPreviewsRef.current };
    delete next[key];
    localPreviewsRef.current = next;
    setLocalPreviews(next);
  };

  const processLocalImage = async (
    key: string,
    file: File,
    focus: EditorialCropFocus = { x: 0.5, y: 0.5 },
    preserveAlt = false,
  ) => {
    setProcessingImages((current) => ({ ...current, [key]: true }));
    sourceFilesRef.current[key] = file;
    try {
      const prepared = await prepareEditorialImage(file, { focus });
      const stored = await storeEditorialImage(prepared.blob, file.name);
      await refreshLocalMediaLibrary();
      updateDraft((current) => {
        const index = Number(key.replace('block-', ''));
        const currentAsset = key === 'hero' ? current.hero : current.blocks[index]?.image;
        const nextAlt = preserveAlt && currentAsset && isEditorialLocalMediaSource(currentAsset.src)
          ? currentAsset.alt
          : suggestEditorialAltFromFilename(file.name);
        const asset = createLocalEditorialAsset(stored.key, nextAlt);
        if (key === 'hero') return { ...current, hero: { ...asset, mode: 'editorial-image' } };
        const blocks = current.blocks.map((block, blockIndex) => blockIndex === index ? { ...block, image: asset } : block) as [EditorialBlock, EditorialBlock, EditorialBlock];
        return { ...current, blocks };
      });
      setLocalPreview(key, URL.createObjectURL(stored.blob));
      setCropFocus((current) => ({ ...current, [key]: focus }));
      toast({ title: 'Imagem processada', description: 'A imagem foi preparada localmente. Revise o texto alternativo sugerido antes de salvar.' });
    } catch (error) {
      toast({ title: 'Imagem não processada', description: error instanceof Error ? error.message : 'Não foi possível processar a imagem.', variant: 'destructive' });
    } finally {
      setProcessingImages((current) => ({ ...current, [key]: false }));
    }
  };

  const selectCatalogImage = (key: string, asset: EditorialAssetReference) => {
    delete sourceFilesRef.current[key];
    delete cropFocus[key];
    setCropFocus({ ...cropFocus });
    clearLocalPreview(key);
    updateDraft((current) => {
      if (key === 'hero') return { ...current, hero: { ...asset, mode: 'editorial-image' } };
      const index = Number(key.replace('block-', ''));
      const blocks = current.blocks.map((block, blockIndex) => blockIndex === index ? { ...block, image: asset } : block) as [EditorialBlock, EditorialBlock, EditorialBlock];
      return { ...current, blocks };
    });
  };

  const removeLocalImage = (key: string, fallback: EditorialAssetReference) => {
    delete sourceFilesRef.current[key];
    delete cropFocus[key];
    setCropFocus({ ...cropFocus });
    clearLocalPreview(key);
    selectCatalogImage(key, fallback);
  };

  const selectStoredImage = async (key: string, stored: StoredEditorialImage) => {
    delete sourceFilesRef.current[key];
    delete cropFocus[key];
    setCropFocus({ ...cropFocus });
    clearLocalPreview(key);
    const asset = createLocalEditorialAsset(stored.key, suggestEditorialAltFromFilename(stored.fileName ?? ''));
    const preview = await resolveEditorialAssetPreview(asset);
    if (preview) setLocalPreview(key, preview.src);
    updateDraft((current) => {
      if (key === 'hero') return { ...current, hero: { ...asset, mode: 'editorial-image' } };
      const index = Number(key.replace('block-', ''));
      const blocks = current.blocks.map((block, blockIndex) => blockIndex === index ? { ...block, image: asset } : block) as [EditorialBlock, EditorialBlock, EditorialBlock];
      return { ...current, blocks };
    });
  };

  const adjustLocalImage = (key: string, focus: EditorialCropFocus) => {
    setCropFocus((current) => ({ ...current, [key]: focus }));
    const file = sourceFilesRef.current[key];
    if (file) void processLocalImage(key, file, focus, true);
  };

  const moveToStep = (nextStep: EditorialEditorStep) => {
    if (nextStep > step) {
      const stepErrors = getEditorialStepIssues(draft, step).map(formatEditorialIssue);
      if (stepErrors.length > 0) {
        setErrors(stepErrors);
        toast({ title: 'Revise os campos obrigatórios', description: 'A etapa atual precisa ser validada antes de avançar.', variant: 'destructive' });
        return;
      }
    }
    setErrors([]);
    setStep(nextStep);
    if (nextStep > highestStep) setHighestStep(nextStep);
  };

  const handleSave = async () => {
    const validationErrors = getEditorialStepIssues(draft, 4).map(formatEditorialIssue);
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      toast({ title: 'Rascunho não salvo', description: 'Corrija os campos indicados antes de salvar.', variant: 'destructive' });
      return;
    }

    setIsSaving(true);
    try {
      const payload = { ...withoutId(draft), status: 'draft' as const, revision: activeDraftId ? draft.revision + 1 : 1 };
      const store = getEditorialDraftStore();
      if (activeDraftId) {
        await updateEditorialDraft(activeDraftId, payload, store);
      } else {
        const id = await createEditorialDraft(payload, store);
        setActiveDraftId(id);
      }
      await refreshEditorialList(store);
      setDraft((current) => ({ ...current, revision: payload.revision, status: 'draft' }));
      setIsDirty(false);
      setErrors([]);
      toast({ title: 'Rascunho salvo', description: 'O conteúdo foi salvo apenas como rascunho editorial.' });
    } catch (error) {
      toast({
        title: 'Erro ao salvar rascunho',
        description: getEditorialDraftUserMessage(error, 'salvar'),
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePreview = (id = activeDraftId) => {
    if (isDirty) {
      toast({ title: 'Salve o rascunho antes da prévia', description: 'A pré-visualização usa somente a última versão salva.', variant: 'destructive' });
      return;
    }
    if (!id) {
      toast({ title: 'Rascunho ainda não salvo', description: 'Salve o artigo antes de abrir a pré-visualização.', variant: 'destructive' });
      return;
    }
    navigate(`/admin/editorial/preview/${encodeURIComponent(id)}`);
  };

  const resetEditor = () => {
    setDraft(createInitialEditorialDraft());
    setActiveDraftId(undefined);
    replaceLocalPreviews({});
    sourceFilesRef.current = {};
    setCropFocus({});
    setStep(1);
    setHighestStep(1);
    setErrors([]);
    setIsDirty(false);
  };

  const handleLoad = async (id: string) => {
    if (isDirty && id !== activeDraftId && !window.confirm('Há alterações não salvas. Deseja descartá-las e abrir este artigo?')) return;
    setIsLoading(true);
    try {
      const loaded = await getEditorialDraft(id);
      if (!loaded) throw new Error('Rascunho não encontrado.');
      const hydrated = await restoreLocalAltSuggestions(hydrateEditorialDraft(loaded));
      sourceFilesRef.current = {};
      setCropFocus({});
      setDraft(hydrated);
      await loadLocalPreviews(hydrated);
      setActiveDraftId(id);
      setStep(1);
      setHighestStep(1);
      setIsDirty(false);
      setErrors([]);
    } catch (error) {
      toast({ title: 'Não foi possível abrir o rascunho', description: getEditorialDraftUserMessage(error, 'carregar'), variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleNew = () => {
    if (isDirty && !window.confirm('Há alterações não salvas. Iniciar um novo rascunho?')) return;
    resetEditor();
  };

  const isPublishedInHomologation = (item: EditorialDraftRecord): boolean => publishedSlugs.has(item.slug) && item.status === 'review';
  const canApproveItem = (item: EditorialDraftRecord): boolean => item.status === 'draft' || (item.status === 'review' && !publishedSlugs.has(item.slug));
  const canDeleteItem = (item: EditorialDraftRecord): boolean => !publishedSlugs.has(item.slug) && item.status !== 'published';
  const editorialStatusLabel = (item: EditorialDraftRecord): string => {
    if (isPublishedInHomologation(item) || item.status === 'published') return 'Publicado em homologação';
    if (item.status === 'review') return 'Aprovado';
    if (item.status === 'scheduled') return 'Agendado';
    if (item.status === 'archived') return 'Arquivado';
    return 'Rascunho';
  };

  const filteredDrafts = useMemo(() => drafts.filter((item) => {
    if (draftFilter === 'all') return true;
    if (draftFilter === 'published') return isPublishedInHomologation(item) || item.status === 'published';
    if (draftFilter === 'review') return item.status === 'review' && !publishedSlugs.has(item.slug);
    return item.status === 'draft';
  }), [draftFilter, drafts, publishedSlugs]);

  const handleDeleteRequest = (item: EditorialDraftRecord) => {
    if (!canDeleteItem(item)) {
      toast({ title: 'Exclusão não disponível', description: 'Artigos com publicação local preservada não podem ser excluídos por este fluxo.', variant: 'destructive' });
      return;
    }
    if (isDirty && activeDraftId === item.id && !window.confirm('Há alterações não salvas. Deseja descartá-las antes de excluir este rascunho?')) return;
    setPendingAction({ kind: 'delete', item });
  };

  const handlePublishRequest = (item: EditorialDraftRecord) => {
    if (isDirty && activeDraftId === item.id) {
      toast({ title: 'Salve o rascunho antes da aprovação', description: 'A aprovação local usa somente a última versão salva.', variant: 'destructive' });
      return;
    }
    const candidate = activeDraftId === item.id ? draft : item;
    const validationErrors = getEditorialStepIssues(candidate, 4).map(formatEditorialIssue);
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      toast({ title: 'Artigo não pode ser aprovado', description: 'Corrija os campos indicados antes da aprovação local.', variant: 'destructive' });
      return;
    }
    setPendingAction({ kind: 'publish', item });
  };

  const executePendingAction = async () => {
    if (!pendingAction) return;
    setIsProcessingAction(true);
    const store = getEditorialDraftStore();
    try {
      if (pendingAction.kind === 'delete') {
        await deleteEditorialDraft(pendingAction.item.id, store);
        await refreshEditorialList(store);
        if (activeDraftId === pendingAction.item.id) resetEditor();
        toast({ title: 'Rascunho excluído', description: 'O artigo foi removido somente do ambiente local.' });
      } else {
        const publication = await publishEditorialDraft(pendingAction.item.id, user?.id ?? 'admin-local', store);
        await refreshEditorialList(store);
        if (activeDraftId === pendingAction.item.id) {
          const refreshed = await getEditorialDraft(pendingAction.item.id, store);
          if (refreshed) setDraft(refreshed);
          setIsDirty(false);
          setErrors([]);
        }
        toast({ title: 'Artigo aprovado e publicado localmente', description: `A versão ${publication.publication_version} está disponível apenas no ambiente de homologação.` });
      }
      setPendingAction(null);
    } catch (error) {
      toast({
        title: pendingAction.kind === 'delete' ? 'Exclusão não realizada' : 'Aprovação não realizada',
        description: getEditorialDraftUserMessage(error, pendingAction.kind === 'delete' ? 'excluir' : 'publicar'),
        variant: 'destructive',
      });
    } finally {
      setIsProcessingAction(false);
    }
  };

  const handlePublishCurrentDraft = () => {
    if (!activeDraftId) {
      toast({ title: 'Rascunho ainda não salvo', description: 'Salve o artigo antes de aprovar e publicar localmente.', variant: 'destructive' });
      return;
    }
    const item = drafts.find((candidate) => candidate.id === activeDraftId);
    if (!item) {
      toast({ title: 'Rascunho não encontrado', description: 'Atualize a listagem antes de continuar.', variant: 'destructive' });
      return;
    }
    handlePublishRequest(item);
  };

  return (
    <>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <Card>
        <CardHeader className="border-b border-border">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <FilePlus2 className="h-5 w-5 text-primary" aria-hidden="true" />
                Editor editorial manual
              </CardTitle>
              <p className="mt-1 text-sm font-medium text-primary">Lodi Editorial — Agente Editorial Jurídico</p>
              <p className="mt-1 text-sm text-muted-foreground">Quatro etapas para preparar um rascunho estruturado, sem publicação nesta etapa.</p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Badge variant="outline" className="border-primary/40 text-primary">Rascunho local</Badge>
              <Badge variant="outline" className="border-border text-muted-foreground">
                {EDITORIAL_DRAFTS_MODE === 'emulator' ? 'Firestore Emulator local' : 'Memória local'}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6 pt-6">
          <nav aria-label="Etapas do editor" className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {STEP_LABELS.map((label, index) => {
              const itemStep = (index + 1) as EditorialEditorStep;
              const available = itemStep <= highestStep;
              return (
                <button
                  key={label}
                  type="button"
                  disabled={!available}
                  aria-current={step === itemStep ? 'step' : undefined}
                  onClick={() => available && moveToStep(itemStep)}
                  className={`rounded-md border px-3 py-2 text-left text-xs transition-colors ${step === itemStep ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground'} ${available ? 'hover:bg-secondary/50' : 'cursor-not-allowed opacity-50'}`}
                >
                  <span className="mb-1 block font-semibold uppercase tracking-[0.08em]">Etapa {itemStep}</span>
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <ErrorList errors={errors} />

          {step === 1 && (
            <section aria-labelledby="editor-identification-title" className="space-y-5">
              <div>
                <h2 id="editor-identification-title" className="font-display text-2xl text-foreground">Identificação</h2>
                <p className="text-sm text-muted-foreground">Defina a área, o título e a identidade visual inicial do artigo.</p>
              </div>
              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="editor-title">Título <span className="text-destructive">*</span></Label>
                  <Input id="editor-title" value={draft.title} onChange={(event) => handleTitleChange(event.target.value)} className={inputClassName} required />
                  {heroTitleLayout.needsShortTitle ? (
                    <p role="status" className="rounded-md border border-primary/30 bg-primary/5 p-2 text-xs leading-relaxed text-muted-foreground">
                      Este título pode exigir redução tipográfica para caber na região central do banner. Considere um título curto específico para o banner; o título editorial completo, o slug e os metadados serão preservados.
                    </p>
                  ) : null}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="editor-category">Área jurídica <span className="text-destructive">*</span></Label>
                  <select id="editor-category" value={draft.category_id} onChange={(event) => handleCategoryChange(event.target.value as LegalAreaId)} className={`w-full rounded-md border px-3 py-2 text-sm ${inputClassName}`}>
                    {editorialCategoryOptions.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="editor-slug">Slug sugerido</Label>
                  <Input id="editor-slug" value={draft.slug} onChange={(event) => updateDraft({ ...draft, slug: event.target.value, seo: { ...draft.seo, canonical_path: `/artigos/${event.target.value}` } })} className={inputClassName} />
                  <p className="text-xs text-muted-foreground">A URL permanente será validada novamente antes de qualquer publicação futura.</p>
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="editor-summary">Resumo editorial <span className="text-destructive">*</span></Label>
                  <Textarea id="editor-summary" value={draft.summary} onChange={(event) => handleSummaryChange(event.target.value)} rows={4} className={inputClassName} required />
                </div>
              </div>
              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Banner da categoria</Label>
                  <div className="overflow-hidden rounded-md border border-border bg-muted">
                    <img src={currentCategory.banner.src} alt={currentCategory.banner.alt} className="h-auto max-h-64 w-full object-contain" />
                  </div>
                  <p className="text-xs text-muted-foreground">Banner selecionado automaticamente pelo catálogo jurídico.</p>
                </div>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="editor-hero-image">Imagem de destaque</Label>
                    <select
                      id="editor-hero-image"
                      value={draft.hero.src}
                      onChange={(event) => {
                        const selected = currentCategory.editorialImages.find((image) => image.src === event.target.value);
                        if (selected) selectCatalogImage('hero', selected);
                        const stored = localMediaLibrary.find((image) => image.src === event.target.value);
                        if (stored) void selectStoredImage('hero', stored);
                      }}
                      className={`w-full rounded-md border px-3 py-2 text-sm ${inputClassName}`}
                    >
                      {isEditorialLocalMediaSource(draft.hero.src) && <option value={draft.hero.src}>Imagem própria processada</option>}
                      {!heroImageIsCurrentCategory && <option value={draft.hero.src}>Imagem atual — selecione uma opção compatível</option>}
                      {currentCategory.editorialImages.map((image) => <option key={image.src} value={image.src}>{image.alt}</option>)}
                      {localMediaLibrary.filter((image) => image.src !== draft.hero.src).map((image) => <option key={image.src} value={image.src}>Reutilizar imagem própria — {image.key.slice(0, 8)}</option>)}
                    </select>
                    {categoryImageIssues.some(({ path }) => path === 'hero.src') && (
                      <p className="text-xs text-destructive">A imagem de destaque atual não está disponível para esta área. Selecione uma imagem do catálogo ou importe uma imagem própria.</p>
                    )}
                    <p className="text-xs text-muted-foreground">Escolha uma imagem do catálogo ou importe uma imagem própria; o banner da categoria permanece separado.</p>
                  </div>
                  <LocalPreviewPicker
                    label="Imagem de destaque"
                    previewSrc={localPreviews.hero ?? draft.hero.src}
                    previewAlt={draft.hero.alt}
                    isProcessing={processingImages.hero ?? false}
                    canRemove={isEditorialLocalMediaSource(draft.hero.src)}
                    cropFocus={sourceFilesRef.current.hero ? (cropFocus.hero ?? { x: 0.5, y: 0.5 }) : undefined}
                    onSelectFile={(file) => void processLocalImage('hero', file, cropFocus.hero)}
                    onRemove={() => removeLocalImage('hero', currentCategory.editorialImages[0])}
                    onCropChange={(focus) => adjustLocalImage('hero', focus)}
                  />
                  <div className="space-y-2">
                    <Label htmlFor="editor-hero-alt">Texto alternativo da imagem <span className="text-destructive">*</span></Label>
                    <Input
                      id="editor-hero-alt"
                      value={draft.hero.alt}
                      onChange={(event) => updateDraft((current) => ({ ...current, hero: { ...current.hero, alt: event.target.value } }))}
                      className={inputClassName}
                      minLength={5}
                      maxLength={300}
                      required
                      aria-describedby="editor-hero-alt-help"
                    />
                    <p id="editor-hero-alt-help" className="text-xs text-muted-foreground">O catálogo preenche este campo automaticamente. Para uma imagem própria, revise a sugestão baseada no nome do arquivo sem acrescentar uma descrição visual não confirmada.</p>
                  </div>
                </div>
              </div>
              <div className="rounded-md border border-border bg-secondary/20 p-3 text-sm text-muted-foreground">
                O banner institucional continua automático pelo catálogo. A imagem de destaque pode ser própria ou do catálogo e precisa de texto alternativo antes do salvamento.
              </div>
            </section>
          )}

          {step === 2 && (
            <section aria-labelledby="editor-content-title" className="space-y-5">
              <div>
                <h2 id="editor-content-title" className="font-display text-2xl text-foreground">Conteúdo editorial</h2>
                <p className="text-sm text-muted-foreground">O formato exige exatamente três blocos, cada um com texto, subtítulo e imagem.</p>
              </div>
              <div className="space-y-5">
                {draft.blocks.map((block, index) => (
                  <Card key={`block-${index}`} className="border-border bg-secondary/10">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">Bloco {index + 1} de 3</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-5 md:grid-cols-[minmax(0,1fr)_14rem]">
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Label htmlFor={`editor-block-${index}-subtitle`}>Subtítulo <span className="text-destructive">*</span></Label>
                          <Input id={`editor-block-${index}-subtitle`} value={block.subtitle} onChange={(event) => updateBlock(index, { subtitle: event.target.value })} className={inputClassName} />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor={`editor-block-${index}-text`}>Conteúdo <span className="text-destructive">*</span></Label>
                          <Textarea id={`editor-block-${index}-text`} value={block.text} onChange={(event) => updateBlock(index, { text: event.target.value })} rows={7} className={inputClassName} />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor={`editor-block-${index}-image`}>Imagem editorial</Label>
                          <select id={`editor-block-${index}-image`} value={block.image.src} onChange={(event) => {
                            const selected = currentCategory.editorialImages.find((image) => image.src === event.target.value);
                            if (selected) selectCatalogImage(`block-${index}`, selected);
                            const stored = localMediaLibrary.find((image) => image.src === event.target.value);
                            if (stored) void selectStoredImage(`block-${index}`, stored);
                          }} className={`w-full rounded-md border px-3 py-2 text-sm ${inputClassName}`}>
                            {isEditorialLocalMediaSource(block.image.src) && <option value={block.image.src}>Imagem própria processada</option>}
                            {!currentCategory.editorialImages.some((image) => image.src === block.image.src) && !isEditorialLocalMediaSource(block.image.src) && <option value={block.image.src}>Imagem atual — selecione uma opção compatível</option>}
                            {currentCategory.editorialImages.map((image) => <option key={image.src} value={image.src}>{image.alt}</option>)}
                            {localMediaLibrary.filter((image) => image.src !== block.image.src).map((image) => <option key={image.src} value={image.src}>Reutilizar imagem própria — {image.key.slice(0, 8)}</option>)}
                          </select>
                          {categoryImageIssues.some(({ path }) => path === `blocks[${index}].image.src`) && (
                            <p className="text-xs text-destructive">A imagem atual não está disponível para esta área. Selecione uma imagem do catálogo ou importe uma imagem própria.</p>
                          )}
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor={`editor-block-${index}-alt`}>Texto alternativo da imagem <span className="text-destructive">*</span></Label>
                          <Input id={`editor-block-${index}-alt`} value={block.image.alt} onChange={(event) => updateBlock(index, { image: { ...block.image, alt: event.target.value } })} className={inputClassName} />
                        </div>
                      </div>
                      <LocalPreviewPicker
                        label={`Imagem do bloco ${index + 1}`}
                        previewSrc={localPreviews[`block-${index}`] ?? block.image.src}
                        previewAlt={block.image.alt}
                        isProcessing={processingImages[`block-${index}`] ?? false}
                        canRemove={isEditorialLocalMediaSource(block.image.src)}
                        cropFocus={sourceFilesRef.current[`block-${index}`] ? (cropFocus[`block-${index}`] ?? { x: 0.5, y: 0.5 }) : undefined}
                        onSelectFile={(file) => void processLocalImage(`block-${index}`, file, cropFocus[`block-${index}`])}
                        onRemove={() => removeLocalImage(`block-${index}`, currentCategory.editorialImages[index])}
                        onCropChange={(focus) => adjustLocalImage(`block-${index}`, focus)}
                      />
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          )}

          {step === 3 && (
            <section aria-labelledby="editor-faq-title" className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 id="editor-faq-title" className="font-display text-2xl text-foreground">Perguntas frequentes</h2>
                  <p className="text-sm text-muted-foreground">Quatro perguntas iniciais podem ser editadas, removidas ou ampliadas.</p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => updateDraft({ ...draft, faq: [...draft.faq, { question: '', answer: '' }] })}>
                  Adicionar pergunta
                </Button>
              </div>
              <div className="space-y-4">
                {draft.faq.length === 0 && <p className="rounded-md border border-dashed border-border p-5 text-sm text-muted-foreground">Nenhuma pergunta adicionada. Você poderá incluir perguntas antes de salvar.</p>}
                {draft.faq.map((item, index) => (
                  <Card key={`faq-${index}`} className="border-border bg-secondary/10">
                    <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
                      <CardTitle className="text-base">Pergunta {index + 1}</CardTitle>
                      <Button type="button" variant="ghost" size="icon" aria-label={`Remover pergunta ${index + 1}`} title="Remover pergunta" onClick={() => updateDraft({ ...draft, faq: draft.faq.filter((_, faqIndex) => faqIndex !== index) })}>
                        <X className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor={`editor-faq-${index}-question`}>Pergunta <span className="text-destructive">*</span></Label>
                        <Input id={`editor-faq-${index}-question`} value={item.question} onChange={(event) => updateFaq(index, { question: event.target.value })} className={inputClassName} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={`editor-faq-${index}-answer`}>Resposta <span className="text-destructive">*</span></Label>
                        <Textarea id={`editor-faq-${index}-answer`} value={item.answer} onChange={(event) => updateFaq(index, { answer: event.target.value })} rows={4} className={inputClassName} />
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              <div className="flex items-start gap-3 rounded-md border border-border bg-secondary/20 p-4 text-sm text-muted-foreground">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <p>A assistência editorial automatizada está reservada para etapa posterior. Esta interface exige revisão e edição humana.</p>
              </div>
            </section>
          )}

          {step === 4 && (
            <section aria-labelledby="editor-review-title" className="space-y-5">
              <div>
                <h2 id="editor-review-title" className="font-display text-2xl text-foreground">Revisão e salvamento</h2>
                <p className="text-sm text-muted-foreground">Confira o resumo. Nesta etapa, o salvamento, a prévia e a aprovação local exigem revisão humana.</p>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-md border border-border p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Identificação</p>
                  <h3 className="mt-2 font-display text-xl text-foreground">{draft.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{currentCategory.label} · /artigos/{draft.slug}</p>
                  <p className="mt-3 text-sm text-muted-foreground">{draft.summary}</p>
                </div>
                <div className="rounded-md border border-border p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Estrutura</p>
                  <p className="mt-2 text-sm text-foreground">{draft.blocks.length} blocos · {draft.faq.length} perguntas · estado: {editorialStatusLabel({ ...draft, id: activeDraftId ?? 'novo' })}</p>
                  <p className="mt-3 text-sm text-muted-foreground">Banner: {currentCategory.banner.alt}</p>
                </div>
              </div>
              <div className="rounded-md border border-border p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Fontes oficiais automáticas</p>
                <ul className="mt-3 grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
                  {sources.map((source) => <li key={source.id} className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{source.label}</li>)}
                </ul>
              </div>
              <div className="rounded-md border border-primary/30 bg-primary/5 p-4 text-sm text-muted-foreground">
                A aprovação cria uma publicação somente no ambiente local de homologação. Nenhuma alteração pública será feita no site oficial.
              </div>
            </section>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
            <Button type="button" variant="outline" onClick={() => moveToStep(Math.max(1, step - 1) as EditorialEditorStep)} disabled={step === 1}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Voltar
            </Button>
            <div className="flex flex-wrap gap-2">
              {step < 4 ? (
                <Button type="button" onClick={() => moveToStep((step + 1) as EditorialEditorStep)}>
                  Continuar <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              ) : (
                <>
                  <Button type="button" variant="outline" onClick={() => handlePreview()} disabled={isSaving}>
                    <Eye className="h-4 w-4" aria-hidden="true" /> Pré-visualizar artigo
                  </Button>
                  <Button type="button" variant="secondary" onClick={handlePublishCurrentDraft} disabled={isSaving || isDirty}>
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Aprovar e publicar
                  </Button>
                  <Button type="button" onClick={handleSave} disabled={isSaving}>
                    <Save className="h-4 w-4" aria-hidden="true" /> {isSaving ? 'Salvando...' : 'Salvar rascunho'}
                  </Button>
                </>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <aside className="space-y-4" aria-label="Rascunhos salvos">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Artigos editoriais</CardTitle>
            <Button type="button" variant="ghost" size="sm" onClick={handleNew}>Novo</Button>
          </CardHeader>
          <CardContent>
            <div className="mb-4 grid grid-cols-2 gap-1 rounded-md border border-border bg-secondary/20 p-1 sm:grid-cols-4" role="group" aria-label="Filtrar artigos editoriais">
              {([
                ['all', 'Todos'],
                ['draft', 'Rascunhos'],
                ['review', 'Aprovados'],
                ['published', 'Publicados'],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setDraftFilter(value)}
                  className={`rounded-sm px-2 py-1.5 text-[0.6875rem] font-semibold transition-colors ${draftFilter === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}
                  aria-pressed={draftFilter === value}
                >
                  {label}
                </button>
              ))}
            </div>
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Carregando rascunhos...</p>
            ) : filteredDrafts.length === 0 ? (
              <p className="text-sm leading-relaxed text-muted-foreground">Nenhum artigo compatível com este filtro.</p>
            ) : (
              <div className="space-y-2">
                {filteredDrafts.map((item) => (
                  <div key={item.id} className={`min-w-0 rounded-md border p-3 transition-colors hover:bg-secondary/50 ${activeDraftId === item.id ? 'border-primary bg-primary/5' : 'border-border'}`}>
                    <button type="button" onClick={() => handleLoad(item.id)} className="block w-full min-w-0 max-w-full text-left">
                      <span className="block max-w-full text-sm font-medium text-foreground [overflow-wrap:anywhere]">{item.title}</span>
                      <span className="mt-1 block max-w-full text-xs text-muted-foreground [overflow-wrap:anywhere]">{editorialCategoryOptions.find((category) => category.id === item.category_id)?.label ?? item.category_id} · revisão {item.revision} · {editorialStatusLabel(item)}</span>
                    </button>
                    <div className="editorial-draft-card-actions mt-3 grid min-w-0 items-start">
                      <Button type="button" variant="ghost" size="sm" className="h-auto min-h-9 min-w-0 max-w-full justify-start whitespace-normal break-words px-2 py-2 text-left text-xs leading-tight text-primary" onClick={() => handlePreview(item.id)}>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Pré-visualizar
                      </Button>
                      <Button type="button" variant="ghost" size="sm" className="h-auto min-h-9 min-w-0 max-w-full justify-start whitespace-normal break-words px-2 py-2 text-left text-xs leading-tight" onClick={() => void handleLoad(item.id)}>
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Editar
                      </Button>
                      {canApproveItem(item) ? (
                        <Button type="button" variant="ghost" size="sm" className="h-auto min-h-9 min-w-0 max-w-full justify-start whitespace-normal break-words px-2 py-2 text-left text-xs leading-tight text-primary" onClick={() => handlePublishRequest(item)}>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Aprovar e publicar
                        </Button>
                      ) : <span />}
                      {canDeleteItem(item) ? (
                        <Button type="button" variant="ghost" size="sm" className="h-auto min-h-9 min-w-0 max-w-full justify-start whitespace-normal break-words px-2 py-2 text-left text-xs leading-tight text-destructive hover:text-destructive" onClick={() => handleDeleteRequest(item)}>
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Excluir
                        </Button>
                      ) : <span />}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <Card className="border-border bg-card">
          <CardContent className="space-y-3 p-5 text-sm text-muted-foreground">
            <p className="font-semibold text-foreground">Escopo desta etapa</p>
            <ul className="list-disc space-y-2 pl-4">
              <li>Persistência somente como rascunho.</li>
              <li>Aprovação e publicação restritas à homologação local.</li>
              <li>Sem upload para R2.</li>
              <li>Sem publicação no site oficial ou agendamento.</li>
              <li>Sem geração por IA.</li>
            </ul>
          </CardContent>
        </Card>
      </aside>
      </div>
      {pendingAction ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="presentation">
          <div className="w-full max-w-lg rounded-md border border-border bg-card p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="editorial-action-dialog-title">
            <h2 id="editorial-action-dialog-title" className="font-display text-2xl text-foreground">
              {pendingAction.kind === 'delete' ? 'Excluir rascunho' : 'Aprovar e publicar localmente'}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {pendingAction.kind === 'delete'
                ? `Tem certeza de que deseja excluir este rascunho? ${pendingAction.item.title}. Esta ação não poderá ser desfeita.`
                : `Aprovar e publicar este artigo no ambiente local de homologação? ${pendingAction.item.title}. Nenhuma publicação será realizada no site oficial.`}
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPendingAction(null)} disabled={isProcessingAction}>Cancelar</Button>
              <Button type="button" variant={pendingAction.kind === 'delete' ? 'destructive' : 'default'} onClick={() => void executePendingAction()} disabled={isProcessingAction}>
                {pendingAction.kind === 'delete' ? 'Excluir rascunho' : 'Aprovar e publicar'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
};

export default EditorialEditor;
