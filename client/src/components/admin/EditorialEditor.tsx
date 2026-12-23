import { useEffect, useLayoutEffect, useMemo, useRef, useState, type TextareaHTMLAttributes } from 'react';
import { AlertCircle, Archive, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Eye, ExternalLink, FilePlus2, Pencil, Save, SlidersHorizontal, Sparkles, Trash2, Upload, X } from 'lucide-react';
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
  archiveEditorialPublication,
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
  type EditorialDraftStore,
} from '@/lib/editorialDrafts';
import {
  changeEditorialCategory,
  createInitialEditorialDraft,
  editorialCategoryOptions,
  getEditorialCategoryImageIssues,
  getEditorialStepIssues,
  formatEditorialIssue,
  hydrateCatalogImageAlts,
  hydrateEditorialDraft,
  slugifyEditorialTitle,
  type EditorialEditorStep,
} from '@/lib/editorialEditorModel';
import { getEditorialSources } from '@/lib/editorialModel';
import { formatEditorialHeroTitle } from '@/lib/editorialHeroTitle';
import {
  EDITORIAL_AI_LOCAL_ENABLED,
  EDITORIAL_DRAFTS_CONFIG_ERROR,
  EDITORIAL_DRAFTS_MODE,
  EDITORIAL_MEDIA_CONFIGURED,
  EDITORIAL_PRODUCTION_ENABLED,
  EDITORIAL_PUBLICATIONS_ENABLED,
} from '@/lib/editorialFeatureFlag';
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
import { EditorialAiActionFeedback, EditorialAiAvailability, EditorialConfirmationModal, useEditorialAssistant } from './EditorialAiAvailability';
import { EDITORIAL_AI_THEME_REQUIRED, isEditorialAiTheme, type EditorialField, type EditorialGrounding } from '@/lib/editorialAiTypes';
import { createEditorialResearchReceipt, getEditorialResearchReceipt, saveEditorialResearchReceipt } from '@/lib/editorialResearchReceipt';
import { undoEditorialGeneration } from '@/lib/editorialAiDraft';

const STEP_LABELS = [
  'Identificação',
  'Conteúdo editorial',
  'Perguntas frequentes',
  'Revisão e salvamento',
] as const;

const inputClassName = 'border-border bg-background text-foreground';
const useAssistant: typeof useEditorialAssistant = import.meta.env.DEV ? useEditorialAssistant : () => ({
  status: 'unavailable', busy: false, phase: undefined, insufficient: false, notice: undefined, target: undefined, review: undefined, run: async () => {}, cancel: () => {},
});

const AutoResizeTextarea = ({ value, className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
  }, [value]);
  return <Textarea ref={ref} value={value} {...props} className={`${className ?? ''} resize-none overflow-hidden`} />;
};

type GroundingReviewState = 'confirmed' | 'needs-review';

const groundingStatusLabels = {
  complete: 'Pesquisa concluída',
  partial: 'Pesquisa parcial',
  insufficient: 'Evidências insuficientes',
  withoutResearch: 'Geração sem pesquisa',
} as const;

const groundingStageFields = (stage: string): string[] => {
  if (stage === 'identification') return ['title', 'summary'];
  if (stage === 'faqs') return ['faqs', 'faq-0-question', 'faq-0-answer', 'faq-1-question', 'faq-1-answer', 'faq-2-question', 'faq-2-answer', 'faq-3-question', 'faq-3-answer'];
  const block = stage.match(/^block-(\d+)$/)?.[1];
  return block === undefined ? [stage] : [`block-${block}-subtitle`, `block-${block}-text`];
};

type EditorialLimitationMessage = {
  kind: 'unavailable' | 'known';
  text: string;
};

const editorialLimitationMessage = (limitation: string): EditorialLimitationMessage => {
  const value = limitation.toLowerCase();
  if (/econn|connection reset|connection refused|timed? ?out|timeout|http\s*[45]\d\d|fetch failed|socket|dns|temporariamente indisponível|fonte indisponível/.test(value)) {
    return {
      kind: 'unavailable',
      text: 'Uma fonte oficial ficou temporariamente indisponível. A pesquisa utilizou as demais fontes disponíveis.',
    };
  }
  if (/índice temático disponível neste piloto/.test(value)) {
    return { kind: 'known', text: 'O índice temático desta área ainda está disponível apenas neste piloto.' };
  }
  if (/não reconhecido|formato|estrutura|texto indisponível|publicação original/.test(value)) {
    return { kind: 'known', text: 'Uma limitação conhecida da fonte reduziu os documentos aproveitáveis nesta pesquisa.' };
  }
  return { kind: 'known', text: 'Uma limitação da fonte reduziu os documentos aproveitáveis nesta pesquisa.' };
};

const EditorialGroundingPanel = ({
  grounding,
  status,
  recommendedSources,
  reviewState,
  onToggleDisclosure,
}: {
  grounding?: EditorialGrounding;
  status: keyof typeof groundingStatusLabels;
  recommendedSources: ReturnType<typeof getEditorialSources>;
  reviewState: Record<string, GroundingReviewState>;
  onToggleDisclosure: (id: string) => void;
}) => {
  const evidence = grounding?.evidence ?? [];
  const citedIds = new Set(Object.values(grounding?.references ?? {}).flat());
  const disclosedIds = new Set(grounding?.disclosedReferenceIds ?? Array.from(citedIds));
  const limitationMessages = grounding?.sources
    .flatMap((source) => source.limitations.map(editorialLimitationMessage)) ?? [];
  const unavailableMessages = Array.from(new Set(limitationMessages.filter((item) => item.kind === 'unavailable').map((item) => item.text)));
  const knownLimitationMessages = Array.from(new Set(limitationMessages.filter((item) => item.kind === 'known').map((item) => item.text)));

  return (
    <div className="space-y-4 rounded-md border border-primary/30 bg-primary/5 p-4" data-testid="editorial-grounding-panel">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">Fundamentação jurídica</p>
          <Badge variant="outline" className="border-primary/40 text-primary">{groundingStatusLabels[status]}</Badge>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {status === 'insufficient'
            ? 'A pesquisa não encontrou evidências suficientes. O artigo ainda pode ser revisado e salvo manualmente.'
            : grounding ? 'Estas são as evidências recuperadas e os vínculos declarados pelo assistente. Confirme cada associação antes de divulgar.' : 'O conteúdo não foi confrontado com fontes recuperadas. Não é apresentado como atualizado ou juridicamente verificado; revise e salve manualmente.'}
        </p>
      </div>

      {grounding && <>
        {grounding.reviewWarnings && <div className="space-y-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
          <h3 className="text-sm font-semibold text-foreground">Pontos para conferência editorial</h3>
          {grounding.reviewCoverage && <p className="text-xs text-muted-foreground">Conferência {grounding.reviewCoverage.status === 'complete' ? 'concluída' : grounding.reviewCoverage.status === 'partial' ? 'parcial' : 'indisponível'} · {grounding.reviewCoverage.reviewedParts} de {grounding.reviewCoverage.totalParts} partes conferidas{grounding.reviewCoverage.referenceDate ? ` · data de referência ${grounding.reviewCoverage.referenceDate}` : ''}.</p>}
          <p className="text-xs text-muted-foreground">A conferência automática é um auxílio e não garante correção jurídica. Revise os alertas antes de aprovar; a edição e o salvamento manual continuam disponíveis.</p>
          {grounding.reviewWarnings.length
            ? <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">{grounding.reviewWarnings.map((warning, index) => <li key={`${index}-${warning}`}>{warning}</li>)}</ul>
            : <p className="text-xs text-muted-foreground">Não foram identificados alertas nesta conferência auxiliar. A revisão humana continua necessária.</p>}
        </div>}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">Documentos e trechos recuperados</h3>
          {evidence.length === 0 && <p className="text-sm text-muted-foreground">Nenhum trecho recuperado.</p>}
          {evidence.map((item) => {
            const cited = citedIds.has(item.id);
            const disclosed = disclosedIds.has(item.id);
            const requiresReview = Object.entries(grounding.references).some(([field, ids]) => ids.includes(item.id)
              && groundingStageFields(field).some((associatedField) => reviewState[associatedField] === 'needs-review'));
            return (
              <details key={item.id} className="rounded-md border border-border bg-background/60 p-3">
                <summary className="cursor-pointer list-none">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="shrink-0 rounded border border-primary/30 px-1.5 py-0.5 text-xs font-semibold text-primary">{item.id}</span>
                    <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{item.title}<span className="mt-1 block text-xs font-normal text-muted-foreground">{item.issuer}{item.number ? ` · nº ${item.number}` : ''}{item.publishedAt ? ` · publicação ${item.publishedAt}` : ''}</span></span>
                    {cited && <Badge variant="outline" className="shrink-0 border-emerald-500/40 text-emerald-700">Vinculada</Badge>}
                  </div>
                </summary>
                <div className="mt-3 space-y-3 pl-9 text-sm text-muted-foreground">
                  <p>{item.locator}: {item.excerpt}</p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                    <label className="flex items-center gap-2 text-foreground">
                      <input type="checkbox" checked={disclosed} onChange={() => onToggleDisclosure(item.id)} />
                      Selecionar para divulgação
                    </label>
                    {requiresReview && <span className="text-amber-700">Associação requer nova conferência após edição.</span>}
                    <a className="inline-flex items-center gap-1 text-primary underline" href={item.url} target="_blank" rel="noreferrer">
                      Documento oficial <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </details>
            );
          })}
        </div>

        {unavailableMessages.length > 0 && <div className="space-y-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
          <h3 className="text-sm font-semibold text-foreground">Indisponibilidade de fontes</h3>
          <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">{unavailableMessages.map((limitation) => <li key={limitation}>{limitation}</li>)}</ul>
        </div>}

        {knownLimitationMessages.length > 0 && <div className="space-y-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
          <h3 className="text-sm font-semibold text-foreground">Limitações conhecidas da pesquisa</h3>
          <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">{knownLimitationMessages.map((limitation) => <li key={limitation}>{limitation}</li>)}</ul>
        </div>}

        <p className="text-xs text-muted-foreground">“Vinculada” identifica referências retornadas pelo assistente. “Selecionar para divulgação” controla apenas a seção pública da pré-visualização. Nenhuma dessas marcações atribui validade automática ao conteúdo.</p>
      </>}

      <details className="rounded-md border border-border bg-background/40 p-3">
        <summary className="cursor-pointer text-sm font-semibold text-foreground">Fontes oficiais recomendadas</summary>
        <p className="mt-2 text-xs text-muted-foreground">Referências pertencentes ao catálogo da área jurídica. Elas são recomendações institucionais e ainda não constituem resultado de pesquisa automatizada.</p>
        <ul className="mt-2 grid gap-2 text-xs text-muted-foreground md:grid-cols-2">{recommendedSources.map((source) => <li key={source.id} className="flex items-start gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />{source.label}</li>)}</ul>
      </details>
    </div>
  );
};

const faqMarks = (faq: EditorialFaqItem[]) => Object.fromEntries(faq.flatMap((item, index) => [
  [`faq-${index}-question`, item.question], [`faq-${index}-answer`, item.answer],
]));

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
        A imagem é validada, recortada em 3:2, convertida para WebP 1200 × 800 e recebe a marca d’água oficial antes de ser armazenada para a publicação.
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
type PendingEditorialAction = { kind: 'delete' | 'publish' | 'archive'; item: EditorialDraftRecord };

const EditorialEditor = ({ initialDraftId, initialStep = 1 }: EditorialEditorProps) => {
  const { toast } = useToast();
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const [draft, setDraft] = useState<EditorialArticleDraft>(() => createInitialEditorialDraft());
  const [drafts, setDrafts] = useState<EditorialDraftRecord[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<string | undefined>();
  const [step, setStep] = useState<EditorialEditorStep>(1);
  const [assisted, setAssisted] = useState(false);
  const [theme, setTheme] = useState('');
  const [themeInvalid, setThemeInvalid] = useState(false);
  const themeInput = useRef<HTMLInputElement>(null);
  const [guidance, setGuidance] = useState('');
  const [reference, setReference] = useState('');
  const [searchOfficial, setSearchOfficial] = useState(true);
  const [grounding, setGrounding] = useState<EditorialGrounding>();
  const [groundingStatus, setGroundingStatus] = useState<keyof typeof groundingStatusLabels>('withoutResearch');
  const [groundingReview, setGroundingReview] = useState<Record<string, GroundingReviewState>>({});
  const [suggestedCategory, setSuggestedCategory] = useState<LegalAreaId>();
  const [pendingAssistantConfirmation, setPendingAssistantConfirmation] = useState<'article' | 'category'>();
  const [generatedFields, setGeneratedFields] = useState<Record<string, string>>({});
  const [imageSuggestions, setImageSuggestions] = useState<string[]>([]);
  const [generationUndo, setGenerationUndo] = useState<{
    before: EditorialArticleDraft; generated: EditorialArticleDraft;
    marks: Record<string, string>; images: string[]; grounding?: EditorialGrounding; groundingReview: Record<string, GroundingReviewState>;
  }>();
  const [generationNotice, setGenerationNotice] = useState('');
  const assistantEnabled = import.meta.env.DEV && EDITORIAL_AI_LOCAL_ENABLED && Boolean(user?.isAdmin);
  const isPreviewEnvironment = import.meta.env.VITE_EDITORIAL_ENVIRONMENT === 'preview';
  const isProductionMode = EDITORIAL_DRAFTS_MODE === 'production';
  const canPublishInEnvironment = !isProductionMode
    || (EDITORIAL_PRODUCTION_ENABLED && EDITORIAL_PUBLICATIONS_ENABLED && EDITORIAL_MEDIA_CONFIGURED);
  const storageLabel = isPreviewEnvironment && isProductionMode
    ? 'Firebase de homologação'
    : isProductionMode ? 'Firebase de produção' : EDITORIAL_DRAFTS_MODE === 'emulator' ? 'Firestore Emulator local' : 'Memória local';
  const assistant = useAssistant(draft, activeDraftId, step, assistantEnabled);
  const [highestStep, setHighestStep] = useState<EditorialEditorStep>(1);
  const [errors, setErrors] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [draftFilter, setDraftFilter] = useState<EditorialDraftFilter>('all');
  const [publicationsBySlug, setPublicationsBySlug] = useState<Record<string, { status: 'published' | 'archived'; version: number }>>({});
  const publishedSlugs = useMemo(() => new Set(Object.entries(publicationsBySlug).filter(([, publication]) => publication.status === 'published').map(([slug]) => slug)), [publicationsBySlug]);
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
    setPublicationsBySlug(Object.fromEntries(publications.map((publication) => [publication.slug, { status: publication.status, version: publication.publication_version }])));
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

  const restoreResearchReceipt = async (owner: string | undefined, id: string, revision: number): Promise<void> => {
    if (!owner) return;
    const receipt = await getEditorialResearchReceipt(owner, id, revision).catch(() => null);
    if (!receipt) return;
    setGrounding({ ...receipt.grounding, theme: '' } as EditorialGrounding);
    setGroundingStatus(receipt.grounding.status);
    setGroundingReview(receipt.reviewState ?? {});
  };

  useEffect(() => {
    let mounted = true;
    setIsLoading(true);
    let store: EditorialDraftStore;
    try {
      store = getEditorialDraftStore();
    } catch (error) {
      if (mounted) {
        setIsLoading(false);
        toast({
          title: 'Ambiente editorial indisponível',
          description: error instanceof Error ? error.message : 'Verifique a configuração do ambiente editorial.',
          variant: 'destructive',
        });
      }
      return;
    }
    void refreshLocalMediaLibrary();
    Promise.all([listEditorialDrafts(store), listEditorialPublications(store)])
      .then(async ([items, publications]) => {
        if (mounted) {
          setDrafts(items);
          setPublicationsBySlug(Object.fromEntries(publications.map((publication) => [publication.slug, { status: publication.status, version: publication.publication_version }])));
        }
        if (!initialDraftId) return;
        const loaded = await getEditorialDraft(initialDraftId, store);
        if (!mounted || !loaded) return;
        const hydrated = await restoreLocalAltSuggestions(hydrateEditorialDraft(loaded));
        if (!mounted) return;
        clearGeneration();
        setDraft(hydrated);
        await loadLocalPreviews(hydrated);
        await restoreResearchReceipt(user?.id, initialDraftId, hydrated.revision);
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
  }, [initialDraftId, initialStep, toast, user?.id]);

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

  const markGroundingNeedsReview = (fields: string[]) => {
    if (!grounding) return;
    setGroundingReview((current) => Object.fromEntries([
      ...Object.entries(current),
      ...fields.map((field) => [field, 'needs-review' as const]),
    ]));
  };

  const updateBlock = (index: number, updates: Partial<EditorialBlock>) => {
    const blocks = draft.blocks.map((block, blockIndex) => blockIndex === index ? { ...block, ...updates } : block) as [EditorialBlock, EditorialBlock, EditorialBlock];
    updateDraft({ ...draft, blocks });
    markGroundingNeedsReview(Object.keys(updates).filter((field) => field === 'subtitle' || field === 'text').map((field) => `block-${index}-${field}`));
  };

  const updateFaq = (index: number, updates: Partial<EditorialFaqItem>) => {
    const faq = draft.faq.map((item, itemIndex) => itemIndex === index ? { ...item, ...updates } : item);
    updateDraft({ ...draft, faq });
    markGroundingNeedsReview(Object.keys(updates).filter((field) => field === 'question' || field === 'answer').map((field) => `faq-${index}-${field}`));
  };

  const handleTitleChange = (title: string) => {
    const slug = slugifyEditorialTitle(title);
    updateDraft({
      ...draft,
      title,
      slug,
      seo: { ...draft.seo, title: title ? `${title} | Lodi Advocacia` : '', canonical_path: slug ? `/artigos/${slug}` : '' },
    });
    markGroundingNeedsReview(['title']);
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
    markGroundingNeedsReview(['summary']);
  };

  const handleCategoryChange = (categoryId: LegalAreaId) => {
    updateDraft(hydrateCatalogImageAlts(changeEditorialCategory({ ...draft, category_id: categoryId }, categoryId)));
    setSuggestedCategory(undefined);
    setGrounding(undefined);
    setGroundingStatus('withoutResearch');
    setGroundingReview({});
  };

  const requestCategorySuggestion = () => {
    if (assistantTheme.length < 5) return;
    void assistant.run({
      input: { operation: 'category', area: draft.category_id, theme: assistantTheme },
      target: 'category',
      replaces: false,
      apply: result => {
        if ('category_id' in result && result.category_id !== draft.category_id) setSuggestedCategory(result.category_id);
      },
    });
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
      if (key === 'hero') {
        const alt = current.hero.src === asset.src && current.hero.alt.trim().length >= 5 && current.hero.alt.length <= 300
          ? current.hero.alt : asset.alt;
        return { ...current, hero: { ...asset, alt, mode: 'editorial-image' } };
      }
      const index = Number(key.replace('block-', ''));
      const blocks = current.blocks.map((block, blockIndex) => blockIndex === index ? {
        ...block,
        image: {
          ...asset,
          alt: block.image.src === asset.src && block.image.alt.trim().length >= 5 && block.image.alt.length <= 300 ? block.image.alt : asset.alt,
        },
      } : block) as [EditorialBlock, EditorialBlock, EditorialBlock];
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
      if (key === 'hero') {
        const alt = current.hero.src === asset.src && current.hero.alt.trim().length >= 5 && current.hero.alt.length <= 300
          ? current.hero.alt : asset.alt;
        return { ...current, hero: { ...asset, alt, mode: 'editorial-image' } };
      }
      const index = Number(key.replace('block-', ''));
      const blocks = current.blocks.map((block, blockIndex) => blockIndex === index ? {
        ...block,
        image: {
          ...asset,
          alt: block.image.src === asset.src && block.image.alt.trim().length >= 5 && block.image.alt.length <= 300 ? block.image.alt : asset.alt,
        },
      } : block) as [EditorialBlock, EditorialBlock, EditorialBlock];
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
      let savedId = activeDraftId;
      if (savedId) {
        await updateEditorialDraft(savedId, payload, store);
      } else {
        savedId = await createEditorialDraft(payload, store);
        setActiveDraftId(savedId);
      }
      let receiptFailed = false;
      if (assistantEnabled && user?.id && grounding && grounding.area === draft.category_id) {
        try {
          await saveEditorialResearchReceipt(await createEditorialResearchReceipt(user.id, savedId, { ...draft, revision: payload.revision }, grounding, generatedFields, groundingReview));
        } catch { receiptFailed = true; }
      }
      await refreshEditorialList(store);
      setDraft((current) => ({ ...current, revision: payload.revision, status: 'draft' }));
      setIsDirty(false);
      setErrors([]);
      toast({ title: 'Rascunho salvo', description: receiptFailed
        ? 'O conteúdo foi salvo, mas não foi possível guardar as referências neste dispositivo.'
        : 'O conteúdo foi salvo apenas como rascunho editorial.' });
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
    assistant.cancel();
    clearGeneration();
    setTheme('');
    setThemeInvalid(false);
    setGuidance('');
    setReference('');
    setSuggestedCategory(undefined);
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
    assistant.cancel();
    setTheme('');
    setThemeInvalid(false);
    setGuidance('');
    setReference('');
    setSuggestedCategory(undefined);
    setIsLoading(true);
    try {
      const loaded = await getEditorialDraft(id);
      if (!loaded) throw new Error('Rascunho não encontrado.');
      const hydrated = await restoreLocalAltSuggestions(hydrateEditorialDraft(loaded));
      clearGeneration();
      sourceFilesRef.current = {};
      setCropFocus({});
      setDraft(hydrated);
      await loadLocalPreviews(hydrated);
      await restoreResearchReceipt(user?.id, id, hydrated.revision);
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
  const isArchivedPublication = (item: EditorialDraftRecord): boolean => publicationsBySlug[item.slug]?.status === 'archived' || item.status === 'archived';
  const canApproveItem = (item: EditorialDraftRecord): boolean => item.status === 'draft'
    || (item.status === 'review' && !publishedSlugs.has(item.slug)
      && !(publicationsBySlug[item.slug]?.status === 'archived'
        && (publicationsBySlug[item.slug]?.version ?? 0) >= item.revision));
  const canDeleteItem = (item: EditorialDraftRecord): boolean => !publicationsBySlug[item.slug] && item.status !== 'published';
  const canArchiveItem = (item: EditorialDraftRecord): boolean => publicationsBySlug[item.slug]?.status === 'published' && item.status !== 'archived';
  const editorialStatusLabel = (item: EditorialDraftRecord): string => {
    if (isPublishedInHomologation(item) || item.status === 'published') return isProductionMode ? 'Publicado' : 'Publicado em homologação';
    if (isArchivedPublication(item)) return 'Arquivado';
    if (item.status === 'review') return 'Aprovado';
    if (item.status === 'scheduled') return 'Agendado';
    return 'Rascunho';
  };

  const filteredDrafts = useMemo(() => drafts.filter((item) => {
    if (draftFilter === 'all') return true;
    if (draftFilter === 'published') return isPublishedInHomologation(item) || item.status === 'published';
    if (draftFilter === 'review') return item.status === 'review' && !publishedSlugs.has(item.slug);
    return item.status === 'draft';
  }), [draftFilter, drafts, publicationsBySlug, publishedSlugs]);

  const handleDeleteRequest = (item: EditorialDraftRecord) => {
    if (!canDeleteItem(item)) {
      toast({ title: 'Exclusão não disponível', description: 'Artigos com publicação preservada não podem ser excluídos por este fluxo.', variant: 'destructive' });
      return;
    }
    if (isDirty && activeDraftId === item.id && !window.confirm('Há alterações não salvas. Deseja descartá-las antes de excluir este rascunho?')) return;
    setPendingAction({ kind: 'delete', item });
  };

  const handlePublishRequest = (item: EditorialDraftRecord) => {
    if (!canPublishInEnvironment) {
      toast({
        title: 'Publicação oficial desativada',
        description: 'A publicação oficial exige autorização explícita das configurações de produção.',
        variant: 'destructive',
      });
      return;
    }
    if (isDirty && activeDraftId === item.id) {
      toast({ title: 'Salve o rascunho antes da aprovação', description: isProductionMode ? 'A aprovação usa somente a última versão salva.' : 'A aprovação local usa somente a última versão salva.', variant: 'destructive' });
      return;
    }
    const candidate = activeDraftId === item.id ? draft : item;
    const validationErrors = getEditorialStepIssues(candidate, 4).map(formatEditorialIssue);
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      toast({ title: 'Artigo não pode ser aprovado', description: isPreviewEnvironment ? 'Corrija os campos indicados antes da aprovação no preview.' : isProductionMode ? 'Corrija os campos indicados antes da aprovação.' : 'Corrija os campos indicados antes da aprovação local.', variant: 'destructive' });
      return;
    }
    setPendingAction({ kind: 'publish', item });
  };

  const handleArchiveRequest = (item: EditorialDraftRecord) => {
    if (!canArchiveItem(item)) {
      toast({ title: 'Arquivamento não disponível', description: 'Somente artigos publicados podem ser arquivados.', variant: 'destructive' });
      return;
    }
    setPendingAction({ kind: 'archive', item });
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
        toast({ title: 'Rascunho excluído', description: isPreviewEnvironment ? 'O rascunho foi excluído somente do projeto de homologação.' : isProductionMode ? 'O rascunho foi excluído do ambiente editorial.' : 'O artigo foi removido somente do ambiente local.' });
      } else if (pendingAction.kind === 'archive') {
        const owner = user?.id ?? 'admin-local';
        await archiveEditorialPublication(pendingAction.item.slug, owner, store);
        await refreshEditorialList(store);
        toast({ title: 'Artigo arquivado', description: 'O artigo deixou de ser exibido publicamente e permanece preservado no histórico editorial.' });
      } else {
        const owner = user?.id ?? 'admin-local';
        const receipt = await getEditorialResearchReceipt(owner, pendingAction.item.id, pendingAction.item.revision);
        const publication = await publishEditorialDraft(pendingAction.item.id, owner, store, { receipt });
        await refreshEditorialList(store);
        if (activeDraftId === pendingAction.item.id) {
          const refreshed = await getEditorialDraft(pendingAction.item.id, store);
          if (refreshed) setDraft(refreshed);
          setIsDirty(false);
          setErrors([]);
        }
        toast({
          title: isPreviewEnvironment ? 'Artigo publicado no preview' : isProductionMode ? 'Artigo aprovado e publicado' : 'Artigo aprovado e publicado localmente',
          description: isPreviewEnvironment
            ? `A versão ${publication.publication_version} está disponível somente no preview protegido.`
            : isProductionMode
              ? `A versão ${publication.publication_version} foi publicada no ambiente oficial.`
              : `A versão ${publication.publication_version} está disponível apenas no ambiente de homologação.`,
        });
      }
      setPendingAction(null);
    } catch (error) {
      toast({
        title: pendingAction.kind === 'delete' ? 'Exclusão não realizada' : pendingAction.kind === 'archive' ? 'Arquivamento não realizado' : 'Aprovação não realizada',
        description: getEditorialDraftUserMessage(error, pendingAction.kind === 'delete' ? 'excluir' : pendingAction.kind === 'archive' ? 'arquivar' : 'publicar'),
        variant: 'destructive',
      });
    } finally {
      setIsProcessingAction(false);
    }
  };

  const handlePublishCurrentDraft = () => {
    if (!activeDraftId) {
      toast({ title: 'Rascunho ainda não salvo', description: isPreviewEnvironment ? 'Salve o artigo antes de aprovar e publicar no preview.' : isProductionMode ? 'Salve o artigo antes de aprovar e publicar.' : 'Salve o artigo antes de aprovar e publicar localmente.', variant: 'destructive' });
      return;
    }
    const item = drafts.find((candidate) => candidate.id === activeDraftId);
    if (!item) {
      toast({ title: 'Rascunho não encontrado', description: 'Atualize a listagem antes de continuar.', variant: 'destructive' });
      return;
    }
    handlePublishRequest(item);
  };

  const assistantTheme = theme.trim() || draft.title.trim();
  const researchId = searchOfficial && grounding && grounding.area === draft.category_id &&
    grounding.theme === assistantTheme && grounding.expiresAt > Date.now() ? grounding.id : undefined;
  const clearGeneration = () => {
    setGeneratedFields({});
    setImageSuggestions([]);
    setGenerationUndo(undefined);
    setGenerationNotice('');
    setGrounding(undefined);
    setGroundingStatus('withoutResearch');
    setGroundingReview({});
  };
  const rememberGeneration = (next: EditorialArticleDraft, marks: Record<string, string>, images = imageSuggestions) => {
    setGenerationUndo({ before: draft, generated: next, marks: generatedFields, images: imageSuggestions, grounding, groundingReview });
    setGeneratedFields({ ...generatedFields, ...marks });
    setImageSuggestions(images);
    setGenerationNotice('');
    setErrors([]);
    updateDraft(next);
  };
  const generatedMark = (key: string, value: string) => assistantEnabled && value && generatedFields[key] === value
    ? <p className="text-xs text-muted-foreground">Gerado pelo assistente</p> : null;

  const fieldActions = (target: string, field: EditorialField, current: string, apply: (text: string) => EditorialArticleDraft, context = '') => {
    if (!assistantEnabled) return null;
    const tasks = [
      ['suggest', { title: 'Sugerir título', summary: 'Gerar resumo', subtitle: 'Gerar subtítulo', text: 'Gerar conteúdo do bloco', question: 'Reformular pergunta', answer: 'Reformular resposta' }[field]],
      ['improve', 'Melhorar redação'],
      ['proofread', 'Revisar ortografia e gramática'],
    ] as const;
    const availableTasks = tasks.filter(([operation]) => operation === 'suggest' || current.trim().length >= 3);
    const tooltip = [
      availableTasks.some(([operation]) => operation === 'suggest') ? (current.trim() ? 'Gere novamente' : 'Gere') : '',
      availableTasks.some(([operation]) => operation === 'improve') ? 'melhore a redação' : '',
      availableTasks.some(([operation]) => operation === 'proofread') ? 'revise a ortografia' : '',
    ].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' ou $1') + ' deste campo.';
    return <>
      {generatedMark(target, current)}
      <details className="editorial-assistant-menu">
        <summary title={tooltip} aria-label="Editar com assistente" aria-describedby={`assistant-tooltip-${target}`} className="inline-flex cursor-pointer list-none items-center rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Sparkles className="mr-1.5 h-3.5 w-3.5 text-primary" aria-hidden="true" /> Editar com assistente
          <ChevronDown className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
        </summary>
        <span id={`assistant-tooltip-${target}`} className="sr-only">{tooltip}</span>
        <div className="mt-2 space-y-2 rounded-md border border-border bg-secondary/10 p-2">
          <div className="flex flex-wrap gap-1">
            {availableTasks.map(([operation, label]) => (
              <Button key={operation} type="button" variant="ghost" size="sm"
                disabled={assistant.busy || assistant.status !== 'available' || (field !== 'title' && assistantTheme.length < 5)}
                onClick={() => void assistant.run({
                  input: { operation, field, area: draft.category_id,
                    theme: assistantTheme || 'Título para artigo da área selecionada', context, current: operation === 'suggest' && field !== 'answer' && field !== 'question' ? '' : current,
                    ...(researchId ? { researchId } : {}) },
                  target, replaces: Boolean(current.trim()),
                  apply: result => {
                    if ('text' in result) {
                      rememberGeneration(apply(result.text), { [target]: result.text });
                      if (result.grounding && grounding) setGrounding({ ...grounding, references: { ...grounding.references, [target]: result.grounding.references[operation] } });
                      else if (grounding) setGrounding({ ...grounding, references: { ...grounding.references, [target]: [] } });
                      setGroundingReview((current) => ({ ...current, [target]: 'confirmed' }));
                    }
                  },
                })}>{label}</Button>
            ))}
          </div>
          <EditorialAiActionFeedback assistant={assistant} target={target} />
        </div>
      </details>
    </>;
  };

  const applyAssistedTitle = (title: string) => {
    const slug = draft.slug && (activeDraftId || draft.slug !== slugifyEditorialTitle(draft.title)) ? draft.slug : slugifyEditorialTitle(title);
    const seoTitle = draft.seo.title;
    return { title, slug, seo: { ...draft.seo,
      title: !seoTitle || seoTitle === `${draft.title} | Lodi Advocacia` ? `${title} | Lodi Advocacia` : seoTitle,
      canonical_path: slug !== draft.slug && (!draft.seo.canonical_path || draft.seo.canonical_path === `/artigos/${draft.slug}`)
        ? `/artigos/${slug}` : draft.seo.canonical_path,
    } };
  };
  const assistedSummary = (summary: string) => ({
    summary,
    seo: { ...draft.seo, description: draft.seo.description || `Informações gerais sobre ${currentCategory.label.toLowerCase()} e análise individualizada do caso concreto.` },
  });
  const hasArticleText = Boolean(draft.title.trim() || draft.summary.trim() || draft.blocks.some(block => block.text.trim() || block.subtitle.trim())
    || draft.faq.some(item => item.answer.trim() || item.question.trim()));
  const validateArticleTheme = () => {
    const valid = isEditorialAiTheme(theme);
    setThemeInvalid(!valid);
    if (!valid) themeInput.current?.focus();
    return valid;
  };
  const runArticleGeneration = (search = searchOfficial) => {
    if (!validateArticleTheme()) return;
    void assistant.run({
      input: { operation: 'article', area: draft.category_id, theme: theme.trim(), guidance, reference, search },
      target: 'article', replaces: hasArticleText,
      apply: result => {
        if (!('article' in result)) return;
        const { title, summary, blocks, faq } = result.article;
        const identity = applyAssistedTitle(title);
        const marks = { title, summary, ...faqMarks(faq) };
        blocks.forEach((block, index) => {
          Object.assign(marks, { [`block-${index}-subtitle`]: block.subtitle, [`block-${index}-text`]: block.text });
        });
        rememberGeneration({
          ...draft, ...identity, summary, faq,
          seo: { ...identity.seo, description: assistedSummary(summary).seo.description },
          blocks: draft.blocks.map((block, index) => ({ ...block, subtitle: blocks[index].subtitle, text: blocks[index].text })) as typeof draft.blocks,
        }, marks, blocks.map(block => block.imageSuggestion));
        const nextGrounding = result.grounding
          ? { ...result.grounding, disclosedReferenceIds: Array.from(new Set(Object.values(result.grounding.references).flat())) }
          : undefined;
        setGrounding(nextGrounding);
        setGroundingStatus(nextGrounding ? nextGrounding.status : 'withoutResearch');
        setGroundingReview({});
        setStep(1);
        setGenerationNotice(result.grounding
          ? result.grounding.status === 'partial'
            ? 'Artigo preenchido com pesquisa parcial. Algumas fontes não responderam. Revise o conteúdo e a fundamentação.'
            : 'Artigo preenchido com referências oficiais recuperadas. Revise o conteúdo e a fundamentação.'
          : 'Artigo preenchido sem pesquisa jurídica. Revise os campos e confirme as informações antes de publicar.');
        window.requestAnimationFrame(() => document.getElementById('editor-title')?.focus());
      },
    });
  };
  const generateArticle = () => {
    if (!validateArticleTheme()) return;
    if (hasArticleText) setPendingAssistantConfirmation('article');
    else runArticleGeneration();
  };

  return (
    <>
      <EditorialConfirmationModal
        open={Boolean(pendingAssistantConfirmation)}
        title={pendingAssistantConfirmation === 'category' ? 'Alterar área jurídica?' : 'Substituir conteúdo do artigo?'}
        description={pendingAssistantConfirmation === 'category'
          ? 'O banner, as referências e as imagens automáticas serão atualizados. Imagens próprias e escolhas manuais serão preservadas.'
          : 'Os textos atuais serão substituídos pelo conteúdo gerado. Você poderá desfazer essa alteração.'}
        confirmLabel={pendingAssistantConfirmation === 'category' ? 'Alterar área' : 'Substituir conteúdo'}
        onCancel={() => setPendingAssistantConfirmation(undefined)}
        onConfirm={() => {
          const action = pendingAssistantConfirmation;
          setPendingAssistantConfirmation(undefined);
          if (action === 'category' && suggestedCategory) handleCategoryChange(suggestedCategory);
          if (action === 'article') runArticleGeneration();
        }}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <Card>
        <CardHeader className="border-b border-border">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <FilePlus2 className="h-5 w-5 text-primary" aria-hidden="true" />
                Editor de artigos
              </CardTitle>
              <p className="mt-1 text-sm font-medium text-primary">Lodi Editorial — Agente Editorial Jurídico</p>
              <p className="mt-1 text-sm text-muted-foreground">Prepare e revise o artigo em quatro etapas.</p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Badge variant="outline" className="border-primary/40 text-primary">{isProductionMode ? 'Ambiente editorial' : 'Rascunho local'}</Badge>
              <Badge variant="outline" className="border-border text-muted-foreground">{storageLabel}</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6 pt-6">
          {EDITORIAL_DRAFTS_CONFIG_ERROR && (
            <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              {EDITORIAL_DRAFTS_CONFIG_ERROR}
            </div>
          )}
          {assistantEnabled && <EditorialAiAvailability assistant={assistant} />}
          {assistantEnabled && generationUndo && (
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <p>Conteúdo gerado com assistência automatizada. Revise as informações jurídicas antes da aprovação.</p>
              <Button type="button" variant="outline" size="sm" onClick={() => {
                assistant.cancel();
                updateDraft(undoEditorialGeneration(draft, generationUndo.before, generationUndo.generated));
                setGeneratedFields(generationUndo.marks);
                setImageSuggestions(generationUndo.images);
                setGrounding(generationUndo.grounding);
                setGroundingReview(generationUndo.groundingReview);
                setGenerationUndo(undefined);
                setGenerationNotice('Geração desfeita nos campos que não foram alterados manualmente.');
              }}>Desfazer última geração</Button>
            </div>
          )}
          {assistantEnabled && generationNotice && <p role="status" className="text-sm text-muted-foreground">{generationNotice}</p>}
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
                  {fieldActions('title', 'title', draft.title, title => ({ ...draft, ...applyAssistedTitle(title) }))}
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
                  {assistantEnabled && <Button type="button" variant="outline" size="sm" className="mt-2" disabled={assistant.busy || assistant.status !== 'available' || assistantTheme.length < 5} onClick={requestCategorySuggestion}>
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Sugerir área
                  </Button>}
                  {assistantEnabled && <EditorialAiActionFeedback assistant={assistant} target="category" />}
                  {suggestedCategory && <div className="mt-2 space-y-2 rounded-md border border-primary/30 bg-primary/5 p-2 text-xs text-muted-foreground" role="status">
                    <p>O assistente sugere <strong className="text-foreground">{editorialCategoryOptions.find(category => category.id === suggestedCategory)?.label}</strong> para este tema.</p>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" onClick={() => setPendingAssistantConfirmation('category')}>Confirmar área</Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => setSuggestedCategory(undefined)}>Manter atual</Button>
                    </div>
                  </div>}
                </div>
                {assistantEnabled && <div className="space-y-3 rounded-md border border-border p-3 md:col-span-2">
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Modo de criação">
                    <Button type="button" size="sm" variant={assisted ? 'outline' : 'default'} aria-pressed={!assisted} onClick={() => { assistant.cancel(); setAssisted(false); }}>Criar manualmente</Button>
                    <Button type="button" size="sm" variant={assisted ? 'default' : 'outline'} aria-pressed={assisted} onClick={() => setAssisted(true)}>Criar com assistente</Button>
                  </div>
                  {assisted && <>
                    <p className="text-sm text-muted-foreground">A área selecionada será usada para orientar o assistente e definir o catálogo jurídico.</p>
                    <Label htmlFor="assistant-theme">Tema ou título pretendido *</Label>
                    <Input id="assistant-theme" ref={themeInput} required maxLength={180} value={theme}
                      aria-invalid={themeInvalid} aria-describedby={themeInvalid ? 'assistant-theme-error' : undefined}
                      className={themeInvalid ? 'border-destructive focus-visible:ring-destructive' : undefined}
                      onChange={event => {
                        assistant.cancel();
                        setTheme(event.target.value);
                        setThemeInvalid(false);
                      }} />
                    {themeInvalid && <p id="assistant-theme-error" role="alert" className="text-sm text-destructive">{EDITORIAL_AI_THEME_REQUIRED}</p>}
                    <Label htmlFor="assistant-guidance">Orientações complementares (opcional)</Label>
                    <AutoResizeTextarea id="assistant-guidance" maxLength={400} value={guidance} onChange={event => { assistant.cancel(); setGuidance(event.target.value); }} />
                    <Label htmlFor="assistant-reference">Material de referência em texto simples (opcional)</Label>
                    <AutoResizeTextarea id="assistant-reference" maxLength={1500} value={reference} onChange={event => { assistant.cancel(); setReference(event.target.value); }} />
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={searchOfficial} disabled={assistant.busy}
                        onChange={event => { assistant.cancel(); setSearchOfficial(event.target.checked); }} />
                      Pesquisar em fontes oficiais
                    </label>
                    <p className="text-xs text-muted-foreground">A pesquisa externa usa somente termos jurídicos públicos extraídos do tema. Os materiais complementares serão usados localmente.</p>
                    <Button type="button" disabled={assistant.busy || assistant.status !== 'available'}
                      onClick={generateArticle}>Gerar artigo completo</Button>
                    <EditorialAiActionFeedback assistant={assistant} target="article" />
                    {assistant.insufficient && <Button type="button" variant="outline" size="sm"
                      onClick={() => {
                        if (!validateArticleTheme()) return;
                        setSearchOfficial(false);
                        assistant.cancel();
                        if (hasArticleText) setPendingAssistantConfirmation('article');
                        else runArticleGeneration(false);
                      }}>Gerar sem pesquisa</Button>}
                  </>}
                </div>}
                <div className="space-y-2">
                  <Label htmlFor="editor-slug">Slug sugerido</Label>
                  <Input id="editor-slug" value={draft.slug} onChange={(event) => updateDraft({ ...draft, slug: event.target.value, seo: { ...draft.seo, canonical_path: `/artigos/${event.target.value}` } })} className={inputClassName} />
                  <p className="text-xs text-muted-foreground">A URL permanente será validada novamente antes de qualquer publicação futura.</p>
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="editor-summary">Resumo editorial <span className="text-destructive">*</span></Label>
                  <AutoResizeTextarea id="editor-summary" value={draft.summary} onChange={(event) => handleSummaryChange(event.target.value)} rows={4} className={inputClassName} required />
                  {fieldActions('summary', 'summary', draft.summary, summary => ({ ...draft, ...assistedSummary(summary) }))}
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
                          {fieldActions(`block-${index}-subtitle`, 'subtitle', block.subtitle, subtitle => ({
                            ...draft, blocks: draft.blocks.map((item, position) => position === index ? { ...item, subtitle } : item) as typeof draft.blocks,
                          }))}
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor={`editor-block-${index}-text`}>Conteúdo <span className="text-destructive">*</span></Label>
                        <AutoResizeTextarea id={`editor-block-${index}-text`} value={block.text} onChange={(event) => updateBlock(index, { text: event.target.value })} rows={7} className={inputClassName} />
                          {fieldActions(`block-${index}-text`, 'text', block.text, text => ({
                            ...draft, blocks: draft.blocks.map((item, position) => position === index ? { ...item, text } : item) as typeof draft.blocks,
                          }), block.subtitle)}
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor={`editor-block-${index}-image`}>Imagem editorial</Label>
                          {assistantEnabled && imageSuggestions[index] && <p className="text-xs text-muted-foreground">Sugestão de imagem — {imageSuggestions[index]}</p>}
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
                {assistantEnabled && <Button type="button" variant="outline" size="sm"
                  disabled={assistant.busy || assistant.status !== 'available' || assistantTheme.length < 5}
                  onClick={() => void assistant.run({
                    input: { operation: 'faqs', area: draft.category_id, theme: assistantTheme, ...(researchId ? { researchId } : {}) },
                    target: 'faqs',
                    replaces: draft.faq.some(item => Boolean(item.question.trim() || item.answer.trim())),
                    apply: result => {
                      if ('faq' in result) {
                        rememberGeneration({ ...draft, faq: result.faq }, faqMarks(result.faq));
                        if (grounding) setGrounding({ ...grounding, references: { ...grounding.references, faqs: result.grounding?.references.faqs ?? [] } });
                        setGroundingReview((current) => ({ ...current, faqs: 'confirmed' }));
                      }
                    },
                  })}>Gerar perguntas frequentes</Button>}
              </div>
              {assistantEnabled && <EditorialAiActionFeedback assistant={assistant} target="faqs" />}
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
                        {fieldActions(`faq-${index}-question`, 'question', item.question, question => ({
                          ...draft, faq: draft.faq.map((entry, position) => position === index ? { ...entry, question } : entry),
                        }))}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={`editor-faq-${index}-answer`}>Resposta <span className="text-destructive">*</span></Label>
                        <AutoResizeTextarea id={`editor-faq-${index}-answer`} value={item.answer} onChange={(event) => updateFaq(index, { answer: event.target.value })} rows={4} className={inputClassName} />
                        {fieldActions(`faq-${index}-answer`, 'answer', item.answer, answer => ({
                          ...draft, faq: draft.faq.map((entry, position) => position === index ? { ...entry, answer } : entry),
                        }), item.question)}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              <div className="flex items-start gap-3 rounded-md border border-border bg-secondary/20 p-4 text-sm text-muted-foreground">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <p>Revise e edite as perguntas e respostas antes de aprovar o artigo.</p>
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
              <EditorialGroundingPanel
                grounding={grounding}
                status={assistant.insufficient ? 'insufficient' : groundingStatus}
                recommendedSources={sources}
                reviewState={groundingReview}
                onToggleDisclosure={(id) => setGrounding((current) => {
                  if (!current) return current;
                  const selected = new Set(current.disclosedReferenceIds ?? Object.values(current.references).flat());
                  if (selected.has(id)) selected.delete(id); else selected.add(id);
                  return { ...current, disclosedReferenceIds: Array.from(selected) };
                })}
              />
              <div className="rounded-md border border-primary/30 bg-primary/5 p-4 text-sm text-muted-foreground">
                {isPreviewEnvironment
                  ? 'A aprovação cria uma publicação somente neste preview protegido. O site oficial não será alterado.'
                  : isProductionMode
                  ? 'A aprovação e publicação tornam o artigo público no site oficial. Confira o conteúdo e as referências antes de confirmar.'
                  : 'A aprovação cria uma publicação somente no ambiente local de homologação. Nenhuma alteração pública será feita no site oficial.'}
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
                  <Button type="button" variant="secondary" onClick={handlePublishCurrentDraft} disabled={isSaving || isDirty || !canPublishInEnvironment} title={!canPublishInEnvironment ? 'Publicação oficial desativada pelas configurações de produção ou de mídia durável.' : undefined}>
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
                        <Button type="button" variant="ghost" size="sm" className="h-auto min-h-9 min-w-0 max-w-full justify-start whitespace-normal break-words px-2 py-2 text-left text-xs leading-tight text-primary" onClick={() => handlePublishRequest(item)} disabled={!canPublishInEnvironment}>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Aprovar e publicar
                        </Button>
                      ) : <span />}
                      {canArchiveItem(item) ? (
                        <Button type="button" variant="ghost" size="sm" className="h-auto min-h-9 min-w-0 max-w-full justify-start whitespace-normal break-words px-2 py-2 text-left text-xs leading-tight" onClick={() => handleArchiveRequest(item)}>
                          <Archive className="h-3.5 w-3.5" aria-hidden="true" /> Arquivar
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
            <p className="font-semibold text-foreground">{isPreviewEnvironment ? 'Preview isolado' : isProductionMode ? 'Ambiente editorial' : 'Escopo deste ambiente'}</p>
            <ul className="list-disc space-y-2 pl-4">
              <li>{isPreviewEnvironment
                ? 'Persistência no Firebase de homologação, separado da produção.'
                : isProductionMode ? 'Persistência no Firebase de produção.' : EDITORIAL_DRAFTS_MODE === 'emulator' ? 'Persistência no Firestore Emulator local.' : 'Persistência apenas em memória; o conteúdo não sobrevive ao recarregamento.'}</li>
              <li>{isPreviewEnvironment
                ? (canPublishInEnvironment ? 'Publicação habilitada somente neste preview; não altera o site oficial.' : 'Publicação desativada neste preview.')
                : isProductionMode
                  ? (canPublishInEnvironment ? 'Publicação oficial habilitada por configuração explícita.' : 'Publicação oficial desativada por configuração.')
                  : 'Aprovação e publicação restritas à homologação local.'}</li>
              <li>{isPreviewEnvironment
                ? (EDITORIAL_MEDIA_CONFIGURED ? 'Imagens próprias usam o Worker e o bucket de homologação.' : 'Mídia durável não configurada para este preview.')
                : isProductionMode ? (EDITORIAL_MEDIA_CONFIGURED ? 'Mídia própria enviada ao armazenamento durável configurado na publicação.' : 'Mídia durável não configurada para publicação oficial.') : 'Imagens próprias locais; envio durável disponível quando configurado.'}</li>
              {isPreviewEnvironment && <li>Indexação desativada; dados e mídia permanecem isolados da produção.</li>}
              {!isProductionMode && !isPreviewEnvironment && <li>Sem publicação no site oficial ou agendamento.</li>}
            </ul>
          </CardContent>
        </Card>
      </aside>
      </div>
      {pendingAction ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="presentation">
          <div className="w-full max-w-lg rounded-md border border-border bg-card p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="editorial-action-dialog-title">
            <h2 id="editorial-action-dialog-title" className="font-display text-2xl text-foreground">
              {pendingAction.kind === 'delete' ? 'Excluir rascunho' : pendingAction.kind === 'archive' ? 'Arquivar artigo' : isPreviewEnvironment ? 'Aprovar e publicar no preview' : isProductionMode ? 'Aprovar e publicar no site oficial' : 'Aprovar e publicar localmente'}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {pendingAction.kind === 'delete'
                ? `Tem certeza de que deseja excluir este rascunho? ${pendingAction.item.title}. Esta ação não poderá ser desfeita.`
                : pendingAction.kind === 'archive'
                  ? `Retirar este artigo da exibição pública? ${pendingAction.item.title}. O snapshot será preservado como arquivado.`
                  : isPreviewEnvironment
                    ? `Aprovar e publicar este artigo apenas no preview protegido? ${pendingAction.item.title}. O site oficial não será alterado.`
                    : isProductionMode
                    ? `Aprovar e publicar este artigo no site oficial? ${pendingAction.item.title}. Ele ficará disponível publicamente até ser arquivado.`
                    : `Aprovar e publicar este artigo no ambiente local de homologação? ${pendingAction.item.title}. Nenhuma publicação será realizada no site oficial.`}
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPendingAction(null)} disabled={isProcessingAction}>Cancelar</Button>
              <Button type="button" variant={pendingAction.kind === 'delete' ? 'destructive' : 'default'} onClick={() => void executePendingAction()} disabled={isProcessingAction}>
                {pendingAction.kind === 'delete' ? 'Excluir rascunho' : pendingAction.kind === 'archive' ? 'Arquivar artigo' : 'Aprovar e publicar'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
};

export default EditorialEditor;
