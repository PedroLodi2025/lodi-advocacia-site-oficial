import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Firestore,
} from 'firebase/firestore';
import { db, FIREBASE_EMULATORS_ENABLED } from './firebase';
import {
  EDITORIAL_DRAFTS_MODE,
  EDITORIAL_RUNTIME_CONFIG,
  type EditorialDraftsMode,
} from './editorialFeatureFlag';
import { isValidEditorialTransition, validateEditorialDraft, validateEditorialPublication } from './editorialModel';
import { getEditorialCategoryImageIssues, getEditorialPublicationIssues } from './editorialEditorModel';
import { defaultEditorialMediaPreparation } from './editorialWorkerMedia';
import { getStoredEditorialImage, isEditorialLocalMediaSource } from './editorialMedia';
import { prepareEditorialPublication, type EditorialMediaPreparation } from './editorialPublicationPackage';
import type { EditorialResearchReceipt } from './editorialResearchReceipt';
import type { EditorialArticleDraft, EditorialPublication, EditorialTimestamp } from './editorialTypes';

export type EditorialDraftInput = Omit<EditorialArticleDraft, 'created_at' | 'updated_at'> & {
  created_at?: EditorialTimestamp;
  updated_at?: EditorialTimestamp;
};
export type EditorialDraftRecord = EditorialArticleDraft & { id: string };
export type EditorialPublicationRecord = EditorialPublication & { id: string };
export interface EditorialPublishOptions {
  receipt?: EditorialResearchReceipt | null;
  media?: EditorialMediaPreparation;
}

export type EditorialDraftOperation = 'salvar' | 'carregar' | 'listar' | 'excluir' | 'publicar' | 'arquivar';

export interface EditorialDraftStore {
  create(draft: EditorialArticleDraft): Promise<string>;
  update(id: string, draft: EditorialArticleDraft): Promise<void>;
  delete(id: string): Promise<void>;
  get(id: string): Promise<EditorialDraftRecord | null>;
  list(): Promise<EditorialDraftRecord[]>;
  getPublication(slug: string): Promise<EditorialPublicationRecord | null>;
  listPublications(): Promise<EditorialPublicationRecord[]>;
  publish(id: string, reviewedBy: string, options?: EditorialPublishOptions): Promise<EditorialPublicationRecord>;
  archive(slug: string, archivedBy: string): Promise<EditorialPublicationRecord>;
}

const now = (): EditorialTimestamp => Timestamp.now();

const buildValidatedDraft = (input: EditorialDraftInput): EditorialArticleDraft => {
  const timestamp = now();
  const draft = {
    ...input,
    created_at: input.created_at ?? timestamp,
    updated_at: input.updated_at ?? timestamp,
  } as EditorialArticleDraft;
  const result = validateEditorialDraft(draft);
  if (!result.valid) {
    const details = result.issues.map(({ path, message }) => `${path}: ${message}`).join('; ');
    throw new Error(`Rascunho inválido. ${details}`);
  }
  return draft;
};

const withoutUndefined = (value: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined));

const getDraftAssets = (draft: EditorialArticleDraft) => [
  draft.hero,
  ...draft.blocks.map((block) => block.image),
  ...(draft.seo.og_image ? [draft.seo.og_image] : []),
];

const assertDraftReadyForPublication = async (draft: EditorialArticleDraft): Promise<void> => {
  const validation = validateEditorialDraft(draft);
  const issues = [...validation.issues, ...getEditorialCategoryImageIssues(draft), ...getEditorialPublicationIssues(draft)];
  if (issues.length > 0) {
    throw new Error(`Artigo não pode ser aprovado. ${issues.map(({ path, message }) => `${path}: ${message}`).join('; ')}`);
  }
  for (const asset of getDraftAssets(draft)) {
    if (isEditorialLocalMediaSource(asset.src) && !(await getStoredEditorialImage(asset.src))) {
      throw new Error('Uma imagem própria do artigo não está disponível neste dispositivo. Selecione-a novamente antes da aprovação.');
    }
  }
};

const draftAfterApproval = (draft: EditorialArticleDraft, reviewedBy: string, timestamp: EditorialTimestamp): EditorialArticleDraft => ({
  ...draft,
  status: 'review',
  reviewed_at: timestamp,
  reviewed_by: reviewedBy,
  updated_at: timestamp,
});

const draftWithPublicationAssets = (
  draft: EditorialArticleDraft,
  publication: EditorialPublication,
  timestamp: EditorialTimestamp,
): EditorialArticleDraft => ({
  ...draft,
  hero: { ...publication.hero, mode: draft.hero.mode },
  blocks: publication.blocks.map((block) => ({ ...block, image: { ...block.image } })) as EditorialArticleDraft['blocks'],
  seo: {
    ...publication.seo,
    ...(publication.seo.og_image ? { og_image: { ...publication.seo.og_image } } : {}),
  },
  updated_at: timestamp,
});

const publicationChangedDraftAssets = (
  draft: EditorialArticleDraft,
  publication: EditorialPublication,
): boolean => JSON.stringify([draft.hero, draft.blocks, draft.seo])
  !== JSON.stringify([publication.hero, publication.blocks, publication.seo]);

let emulatorConnected = false;

const connectToLocalEmulator = (): void => {
  if (emulatorConnected) return;
  if (FIREBASE_EMULATORS_ENABLED) {
    emulatorConnected = true;
    return;
  }
  connectFirestoreEmulator(db, '127.0.0.1', 8085);
  emulatorConnected = true;
};

export const createFirestoreDraftStore = (database: Firestore): EditorialDraftStore => ({
  async create(draft) {
    const reference = doc(collection(database, 'editorial_articles'));
    await setDoc(reference, withoutUndefined({
      ...draft,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    }));
    return reference.id;
  },
  async update(id, draft) {
    await setDoc(doc(database, 'editorial_articles', id), withoutUndefined({
      ...draft,
      updated_at: serverTimestamp(),
    }));
  },
  async delete(id) {
    const draftReference = doc(database, 'editorial_articles', id);
    await runTransaction(database, async (transaction) => {
      const draftSnapshot = await transaction.get(draftReference);
      if (!draftSnapshot.exists()) throw new Error('Rascunho não encontrado.');
      const draft = draftSnapshot.data() as EditorialArticleDraft;
      const publication = await transaction.get(doc(database, 'editorial_publications', draft.slug));
      if (publication.exists()) throw new Error('Este artigo já possui uma publicação e não pode ser excluído por este fluxo.');
      transaction.delete(draftReference);
    });
  },
  async get(id) {
    const snapshot = await getDoc(doc(database, 'editorial_articles', id));
    return snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as unknown as EditorialDraftRecord) : null;
  },
  async list() {
    const snapshot = await getDocs(query(collection(database, 'editorial_articles'), orderBy('updated_at', 'desc')));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as unknown as EditorialDraftRecord));
  },
  async getPublication(slug) {
    const snapshot = await getDoc(doc(database, 'editorial_publications', slug));
    return snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as unknown as EditorialPublicationRecord) : null;
  },
  async listPublications() {
    const snapshot = await getDocs(collection(database, 'editorial_publications'));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as unknown as EditorialPublicationRecord));
  },
  async publish(id, reviewedBy, options) {
    const draftReference = doc(database, 'editorial_articles', id);
    // Registra primeiro a decisão humana sobre a revisão exata. O conteúdo não
    // muda nessa transição, que é validada por uma regra leve e privada.
    await runTransaction(database, async (transaction) => {
      const draftSnapshot = await transaction.get(draftReference);
      if (!draftSnapshot.exists()) throw new Error('Rascunho não encontrado.');
      const draft = draftSnapshot.data() as EditorialArticleDraft;
      await assertDraftReadyForPublication(draft);
      if (!isValidEditorialTransition(draft.status, 'review')) throw new Error('O estado atual não permite aprovação.');
      const timestamp = Timestamp.now();
      transaction.set(draftReference, withoutUndefined({
        ...draftAfterApproval(draft, reviewedBy, timestamp),
        updated_at: timestamp,
      }));
    });

    // O snapshot é então gravado numa transação própria, que relê a revisão
    // aprovada e o slug. Se houver concorrência, Firestore reexecuta a leitura
    // e as verificações antes do commit.
    const approvedSnapshot = await getDoc(draftReference);
    if (!approvedSnapshot.exists()) throw new Error('Rascunho não encontrado.');
    const approved = approvedSnapshot.data() as EditorialArticleDraft;
    let committed: EditorialPublicationRecord | undefined;
    const commit = async (prepared: EditorialPublication): Promise<EditorialPublicationRecord> => runTransaction(database, async (transaction) => {
      const draftSnapshot = await transaction.get(draftReference);
      if (!draftSnapshot.exists()) throw new Error('Rascunho não encontrado.');
      const draft = draftSnapshot.data() as EditorialArticleDraft;
      await assertDraftReadyForPublication(draft);
      if (draft.status !== 'review' || draft.reviewed_by !== reviewedBy || !draft.reviewed_at
        || draft.revision !== approved.revision || draft.reviewed_at.seconds !== approved.reviewed_at?.seconds
        || draft.reviewed_at.nanoseconds !== approved.reviewed_at?.nanoseconds) {
        throw new Error('A revisão aprovada mudou antes da publicação. Reabra o artigo e confirme novamente.');
      }
      const publicationReference = doc(database, 'editorial_publications', draft.slug);
      const publicationSnapshot = await transaction.get(publicationReference);
      if (publicationSnapshot.exists()) {
        const previous = publicationSnapshot.data() as EditorialPublication;
        if (previous.source_article_id !== (draft.legacy_article_id ?? id)) throw new Error('O slug já está associado a outro artigo.');
        if (previous.publication_version >= draft.revision) throw new Error('Esta revisão já foi publicada.');
      }
      if (publicationChangedDraftAssets(draft, prepared)) {
        const promoted = draftWithPublicationAssets(draft, prepared, Timestamp.now());
        transaction.update(draftReference, {
          hero: promoted.hero,
          blocks: promoted.blocks,
          seo: promoted.seo,
          updated_at: promoted.updated_at,
        });
      }
      transaction.set(publicationReference, prepared);
      return { id: draft.slug, ...prepared };
    });
    await prepareEditorialPublication(id, approved, reviewedBy, options?.receipt ?? null,
      options?.media ?? defaultEditorialMediaPreparation(), async (snapshot) => { committed = await commit(snapshot); });
    return committed!;
  },
  async archive(slug, archivedBy) {
    const publicationReference = doc(database, 'editorial_publications', slug);
    return runTransaction(database, async (transaction) => {
      const snapshot = await transaction.get(publicationReference);
      if (!snapshot.exists()) throw new Error('Publicação não encontrada.');
      const publication = snapshot.data() as EditorialPublication;
      if (publication.status !== 'published') throw new Error('Somente artigos publicados podem ser arquivados.');
      const unpublishedAt = Timestamp.now();
      const archived: EditorialPublication = {
        ...publication,
        status: 'archived',
        unpublished_at: unpublishedAt,
        unpublished_by: archivedBy,
      };
      const validation = validateEditorialPublication(archived, slug);
      if (!validation.valid) throw new Error('Não foi possível arquivar esta publicação.');
      transaction.update(publicationReference, {
        status: 'archived',
        unpublished_at: unpublishedAt,
        unpublished_by: archivedBy,
      });
      return { id: slug, ...archived };
    });
  },
});

const firestoreDraftStore = createFirestoreDraftStore(db);

const createMemoryStore = (): EditorialDraftStore => {
  const records = new Map<string, EditorialDraftRecord>();
  const publications = new Map<string, EditorialPublicationRecord>();
  let sequence = 0;
  let publishQueue: Promise<void> = Promise.resolve();
  return {
    async create(draft) {
      const id = `local-draft-${++sequence}`;
      records.set(id, structuredClone({ ...draft, id }));
      return id;
    },
    async update(id, draft) {
      if (!records.has(id)) throw new Error('Rascunho não encontrado.');
      records.set(id, structuredClone({ ...draft, id }));
    },
    async delete(id) {
      const draft = records.get(id);
      if (!draft) throw new Error('Rascunho não encontrado.');
      if (records.get(id)?.slug && publications.has(draft.slug)) throw new Error('Este artigo já possui uma publicação e não pode ser excluído por este fluxo.');
      records.delete(id);
    },
    async get(id) {
      const draft = records.get(id);
      return draft ? structuredClone(draft) : null;
    },
    async list() {
      return Array.from(records.values())
        .map((draft) => structuredClone(draft))
        .sort((first, second) => second.updated_at.seconds - first.updated_at.seconds);
    },
    async getPublication(slug) {
      return structuredClone(publications.get(slug) ?? null);
    },
    async listPublications() {
      return Array.from(publications.values()).map((publication) => structuredClone(publication));
    },
    async archive(slug, archivedBy) {
      const publication = publications.get(slug);
      if (!publication) throw new Error('Publicação não encontrada.');
      if (publication.status !== 'published') throw new Error('Somente artigos publicados podem ser arquivados.');
      const archived: EditorialPublicationRecord = {
        ...publication,
        status: 'archived',
        unpublished_at: now(),
        unpublished_by: archivedBy,
      };
      const validation = validateEditorialPublication(archived, slug);
      if (!validation.valid) throw new Error('Não foi possível arquivar esta publicação.');
      publications.set(slug, structuredClone(archived));
      return structuredClone(archived);
    },
    async publish(id, reviewedBy, options) {
      const operation = publishQueue.then(async () => {
        const draft = records.get(id);
        if (!draft) throw new Error('Rascunho não encontrado.');
        await assertDraftReadyForPublication(draft);
        if (!isValidEditorialTransition(draft.status, 'review')) throw new Error('O estado atual não permite aprovação.');
        const previous = publications.get(draft.slug);
        if (previous) {
          if (previous.source_article_id !== (draft.legacy_article_id ?? id)) throw new Error('O slug já está associado a outro artigo.');
          if (previous.publication_version >= draft.revision) throw new Error('Esta revisão já foi publicada.');
        }
        const timestamp = now();
        const approvedDraft = draftAfterApproval(draft, reviewedBy, timestamp);
        records.set(id, structuredClone({ ...approvedDraft, id }));
        let committed: EditorialPublicationRecord | undefined;
        await prepareEditorialPublication(id, approvedDraft, reviewedBy, options?.receipt ?? null,
          options?.media ?? defaultEditorialMediaPreparation(), async (snapshot) => {
            const current = records.get(id);
            if (!current || current.revision !== approvedDraft.revision || current.reviewed_at?.seconds !== approvedDraft.reviewed_at?.seconds
              || current.status !== 'review') throw new Error('A revisão foi alterada durante a preparação.');
            const existing = publications.get(draft.slug);
            if (existing?.source_article_id !== undefined && existing.source_article_id !== (draft.legacy_article_id ?? id)) {
              throw new Error('O slug já está associado a outro artigo.');
            }
            if (existing && existing.publication_version >= draft.revision) {
              throw new Error('Esta revisão já foi publicada.');
            }
            if (publicationChangedDraftAssets(current, snapshot)) {
              const promoted = draftWithPublicationAssets(current, snapshot, now());
              records.set(id, structuredClone({ ...promoted, id }));
            }
            committed = { id: draft.slug, ...snapshot };
            publications.set(draft.slug, structuredClone(committed));
          });
        return structuredClone(committed!);
      });
      publishQueue = operation.then(() => undefined, () => undefined);
      return operation;
    },
  };
};

export interface EditorialDraftStoreRuntime {
  draftsMode: EditorialDraftsMode;
  draftsConfigError: string | null;
  publicationsEnabled: boolean;
  mediaConfigured: boolean;
}

export interface EditorialDraftStoreDependencies {
  memory: () => EditorialDraftStore;
  firestore: () => EditorialDraftStore;
  connectEmulator: () => void;
}

const guardProductionStore = (
  store: EditorialDraftStore,
  runtime: EditorialDraftStoreRuntime,
): EditorialDraftStore => ({
  ...store,
  async publish(id, reviewedBy, options) {
    if (!runtime.publicationsEnabled) {
      throw new Error('A publicação oficial está desativada. Configure VITE_EDITORIAL_PUBLICATIONS_ENABLED=true somente após autorização.');
    }
    if (!runtime.mediaConfigured) {
      throw new Error('A publicação oficial exige o serviço de mídia durável configurado (VITE_MEDIA_API_URL).');
    }
    return store.publish(id, reviewedBy, options);
  },
});

export const resolveEditorialDraftStore = (
  runtime: EditorialDraftStoreRuntime,
  dependencies: EditorialDraftStoreDependencies,
): EditorialDraftStore => {
  if (runtime.draftsConfigError) throw new Error(runtime.draftsConfigError);
  if (runtime.draftsMode === 'memory') return dependencies.memory();
  if (runtime.draftsMode === 'emulator') {
    dependencies.connectEmulator();
    return dependencies.firestore();
  }
  return guardProductionStore(dependencies.firestore(), runtime);
};

let memoryStore: EditorialDraftStore | undefined;

export const getEditorialDraftStore = (mode: EditorialDraftsMode = EDITORIAL_DRAFTS_MODE): EditorialDraftStore => {
  const runtime: EditorialDraftStoreRuntime = {
    draftsMode: mode,
    draftsConfigError: EDITORIAL_RUNTIME_CONFIG.draftsConfigError,
    publicationsEnabled: EDITORIAL_RUNTIME_CONFIG.publicationsEnabled,
    mediaConfigured: EDITORIAL_RUNTIME_CONFIG.mediaConfigured,
  };
  return resolveEditorialDraftStore(runtime, {
    memory: () => { memoryStore ??= createMemoryStore(); return memoryStore; },
    firestore: () => firestoreDraftStore,
    connectEmulator: connectToLocalEmulator,
  });
};

export const createEditorialDraft = async (
  input: EditorialDraftInput,
  store = getEditorialDraftStore(),
): Promise<string> => store.create(buildValidatedDraft(input));

export const updateEditorialDraft = async (
  id: string,
  input: EditorialDraftInput,
  store = getEditorialDraftStore(),
): Promise<void> => store.update(id, buildValidatedDraft(input));

export const deleteEditorialDraft = async (
  id: string,
  store = getEditorialDraftStore(),
): Promise<void> => store.delete(id);

export const listEditorialPublications = async (
  store = getEditorialDraftStore(),
): Promise<EditorialPublicationRecord[]> => store.listPublications();

export const publishEditorialDraft = async (
  id: string,
  reviewedBy: string,
  store = getEditorialDraftStore(),
  options?: EditorialPublishOptions,
): Promise<EditorialPublicationRecord> => store.publish(id, reviewedBy, options);

export const archiveEditorialPublication = async (
  slug: string,
  archivedBy: string,
  store = getEditorialDraftStore(),
): Promise<EditorialPublicationRecord> => store.archive(slug, archivedBy);

export const getEditorialDraft = async (
  id: string,
  store = getEditorialDraftStore(),
): Promise<EditorialDraftRecord | null> => store.get(id);

export const listEditorialDrafts = async (
  store = getEditorialDraftStore(),
): Promise<EditorialDraftRecord[]> => store.list();

export const createMemoryEditorialDraftStore = (): EditorialDraftStore => createMemoryStore();

export const getEditorialDraftUserMessage = (error: unknown, operation: EditorialDraftOperation): string => {
  const candidate = error as { code?: unknown; message?: unknown } | null;
  const code = typeof candidate?.code === 'string' ? candidate.code : 'unknown';
  const technicalMessage = typeof candidate?.message === 'string' ? candidate.message : '';
  const production = EDITORIAL_DRAFTS_MODE === 'production';
  console.error('[EditorialDrafts]', { operation, code, errorType: error instanceof Error ? error.name : typeof error });

  if (technicalMessage.includes('VITE_EDITORIAL_') || technicalMessage.includes('Modo de armazenamento editorial') || technicalMessage.includes('modo de produção editorial')) {
    return technicalMessage;
  }
  if (code === 'permission-denied' || technicalMessage.includes('maximum of 1000 expressions')) {
    return production
      ? 'A operação não foi autorizada no ambiente editorial de produção. Verifique sua sessão administrativa.'
      : 'O ambiente local recusou o rascunho. Verifique se o Firestore Emulator está ativo e tente novamente.';
  }
  if (code === 'unavailable' || code === 'failed-precondition') {
    return production
      ? 'O serviço editorial está temporariamente indisponível. Tente novamente.'
      : 'O ambiente local está indisponível. Inicie o Firestore Emulator e tente novamente.';
  }
  if (operation === 'excluir') return 'Não foi possível excluir o rascunho. Verifique se ele ainda não possui publicação.';
  if (operation === 'arquivar') return technicalMessage || 'Não foi possível arquivar o artigo. Atualize a listagem e tente novamente.';
  if (operation === 'publicar') {
    return technicalMessage || (production
      ? 'O artigo não pôde ser aprovado e publicado. Revise os campos e tente novamente.'
      : 'O artigo não pôde ser aprovado no ambiente local. Revise os campos e tente novamente.');
  }
  if (operation === 'carregar' || operation === 'listar') {
    return production
      ? 'Não foi possível recuperar os rascunhos do ambiente editorial.'
      : 'Não foi possível recuperar os rascunhos deste ambiente local.';
  }
  return 'Não foi possível salvar o rascunho. Revise os campos e tente novamente.';
};
