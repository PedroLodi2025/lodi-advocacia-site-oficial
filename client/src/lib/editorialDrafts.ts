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
} from 'firebase/firestore';
import { db, FIREBASE_EMULATORS_ENABLED } from './firebase';
import { EDITORIAL_DRAFTS_MODE, type EditorialDraftsMode } from './editorialFeatureFlag';
import { isValidEditorialTransition, validateEditorialDraft } from './editorialModel';
import { getEditorialCategoryImageIssues, getEditorialPublicationIssues } from './editorialEditorModel';
import { getStoredEditorialImage, isEditorialLocalMediaSource } from './editorialMedia';
import type { EditorialArticleDraft, EditorialPublication, EditorialTimestamp } from './editorialTypes';

export type EditorialDraftInput = Omit<EditorialArticleDraft, 'created_at' | 'updated_at'> & {
  created_at?: EditorialTimestamp;
  updated_at?: EditorialTimestamp;
};
export type EditorialDraftRecord = EditorialArticleDraft & { id: string };
export type EditorialPublicationRecord = EditorialPublication & { id: string };

export type EditorialDraftOperation = 'salvar' | 'carregar' | 'listar' | 'excluir' | 'publicar';

export interface EditorialDraftStore {
  create(draft: EditorialArticleDraft): Promise<string>;
  update(id: string, draft: EditorialArticleDraft): Promise<void>;
  delete(id: string): Promise<void>;
  get(id: string): Promise<EditorialDraftRecord | null>;
  list(): Promise<EditorialDraftRecord[]>;
  getPublication(slug: string): Promise<EditorialPublicationRecord | null>;
  listPublications(): Promise<EditorialPublicationRecord[]>;
  publish(id: string, reviewedBy: string): Promise<EditorialPublicationRecord>;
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

const publicationContentFromDraft = (
  draft: EditorialArticleDraft,
  id: string,
  reviewedBy: string,
  timestamp: EditorialTimestamp,
): EditorialPublication => ({
  schema_version: draft.schema_version,
  title: draft.title,
  category_id: draft.category_id,
  summary: draft.summary,
  slug: draft.slug,
  hero: draft.hero,
  blocks: draft.blocks,
  faq: draft.faq,
  seo: draft.seo,
  status: 'published',
  source_article_id: draft.legacy_article_id ?? id,
  publication_version: draft.revision,
  published_at: timestamp,
  reviewed_at: timestamp,
  reviewed_by: reviewedBy,
});

const draftAfterApproval = (draft: EditorialArticleDraft, reviewedBy: string, timestamp: EditorialTimestamp): EditorialArticleDraft => ({
  ...draft,
  status: 'review',
  reviewed_at: timestamp,
  reviewed_by: reviewedBy,
  updated_at: timestamp,
});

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

const firestoreDraftStore: EditorialDraftStore = {
  async create(draft) {
    const reference = doc(collection(db, 'editorial_articles'));
    await setDoc(reference, withoutUndefined({
      ...draft,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    }));
    return reference.id;
  },
  async update(id, draft) {
    await setDoc(doc(db, 'editorial_articles', id), withoutUndefined({
      ...draft,
      updated_at: serverTimestamp(),
    }));
  },
  async delete(id) {
    const draftReference = doc(db, 'editorial_articles', id);
    await runTransaction(db, async (transaction) => {
      const draftSnapshot = await transaction.get(draftReference);
      if (!draftSnapshot.exists()) throw new Error('Rascunho não encontrado.');
      const draft = draftSnapshot.data() as EditorialArticleDraft;
      const publication = await transaction.get(doc(db, 'editorial_publications', draft.slug));
      if (publication.exists()) throw new Error('Este artigo já possui uma publicação local e não pode ser excluído por este fluxo.');
      transaction.delete(draftReference);
    });
  },
  async get(id) {
    const snapshot = await getDoc(doc(db, 'editorial_articles', id));
    return snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as unknown as EditorialDraftRecord) : null;
  },
  async list() {
    const snapshot = await getDocs(query(collection(db, 'editorial_articles'), orderBy('updated_at', 'desc')));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as unknown as EditorialDraftRecord));
  },
  async getPublication(slug) {
    const snapshot = await getDoc(doc(db, 'editorial_publications', slug));
    return snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as unknown as EditorialPublicationRecord) : null;
  },
  async listPublications() {
    const snapshot = await getDocs(collection(db, 'editorial_publications'));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as unknown as EditorialPublicationRecord));
  },
  async publish(id, reviewedBy) {
    const draftReference = doc(db, 'editorial_articles', id);
    return runTransaction(db, async (transaction) => {
      const draftSnapshot = await transaction.get(draftReference);
      if (!draftSnapshot.exists()) throw new Error('Rascunho não encontrado.');
      const draft = draftSnapshot.data() as EditorialArticleDraft;
      await assertDraftReadyForPublication(draft);
      if (!isValidEditorialTransition(draft.status, 'review')) throw new Error('O estado atual não permite aprovação local.');
      const publicationReference = doc(db, 'editorial_publications', draft.slug);
      const publicationSnapshot = await transaction.get(publicationReference);
      if (publicationSnapshot.exists()) {
        const previous = publicationSnapshot.data() as EditorialPublication;
        if (previous.source_article_id !== (draft.legacy_article_id ?? id)) throw new Error('O slug já está associado a outro artigo.');
        if (previous.publication_version >= draft.revision) throw new Error('Esta revisão já foi publicada no ambiente local.');
      }
      const timestamp = Timestamp.now();
      const approvedDraft = draftAfterApproval(draft, reviewedBy, timestamp);
      const publication = publicationContentFromDraft(draft, id, reviewedBy, timestamp);
      transaction.set(draftReference, withoutUndefined({ ...approvedDraft, updated_at: timestamp }));
      transaction.set(publicationReference, publication);
      return { id: draft.slug, ...publication };
    });
  },
};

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
      if (records.get(id)?.slug && publications.has(draft.slug)) throw new Error('Este artigo já possui uma publicação local e não pode ser excluído por este fluxo.');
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
    async publish(id, reviewedBy) {
      const operation = publishQueue.then(async () => {
        const draft = records.get(id);
        if (!draft) throw new Error('Rascunho não encontrado.');
        await assertDraftReadyForPublication(draft);
        if (!isValidEditorialTransition(draft.status, 'review')) throw new Error('O estado atual não permite aprovação local.');
        const previous = publications.get(draft.slug);
        if (previous) {
          if (previous.source_article_id !== (draft.legacy_article_id ?? id)) throw new Error('O slug já está associado a outro artigo.');
          if (previous.publication_version >= draft.revision) throw new Error('Esta revisão já foi publicada no ambiente local.');
        }
        const timestamp = now();
        const approvedDraft = draftAfterApproval(draft, reviewedBy, timestamp);
        const publication = { id: draft.slug, ...publicationContentFromDraft(draft, id, reviewedBy, timestamp) };
        records.set(id, structuredClone({ ...approvedDraft, id }));
        publications.set(draft.slug, structuredClone(publication));
        return structuredClone(publication);
      });
      publishQueue = operation.then(() => undefined, () => undefined);
      return operation;
    },
  };
};

let memoryStore: EditorialDraftStore | undefined;

export const getEditorialDraftStore = (mode: EditorialDraftsMode = EDITORIAL_DRAFTS_MODE): EditorialDraftStore => {
  if (mode === 'emulator') {
    connectToLocalEmulator();
    return firestoreDraftStore;
  }
  memoryStore ??= createMemoryStore();
  return memoryStore;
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
): Promise<EditorialPublicationRecord> => store.publish(id, reviewedBy);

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
  console.error('[EditorialDrafts]', { operation, code, errorType: error instanceof Error ? error.name : typeof error });

  if (code === 'permission-denied' || technicalMessage.includes('maximum of 1000 expressions')) {
    return 'O ambiente local recusou o rascunho. Verifique se o Firestore Emulator está ativo e tente novamente.';
  }
  if (code === 'unavailable' || code === 'failed-precondition') {
    return 'O ambiente local está indisponível. Inicie o Firestore Emulator e tente novamente.';
  }
  if (operation === 'excluir') return 'Não foi possível excluir o rascunho. Verifique se ele ainda não possui publicação local.';
  if (operation === 'publicar') return technicalMessage || 'O artigo não pôde ser aprovado no ambiente local. Revise os campos e tente novamente.';
  if (operation === 'carregar' || operation === 'listar') {
    return 'Não foi possível recuperar os rascunhos deste ambiente local.';
  }
  return 'Não foi possível salvar o rascunho. Revise os campos e tente novamente.';
};
